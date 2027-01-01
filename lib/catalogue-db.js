import { createDatabaseConnector } from "@aws-amplifygen3/db-js";
import pg from "pg";
import { CatalogueError } from "./catalogue.js";
import { placeById, placeIds } from "./locations.js";
import { categoryById, sortById } from "./newest.js";

export function copiesFrom(holdings) {
  const libraries = new Map();
  for (const holding of holdings ?? []) {
    const code = holding.library || "";
    if (!libraries.has(code)) {
      libraries.set(code, {
        name: holding.libraryName || code || "Sin biblioteca",
        code,
        branches: new Map(),
      });
    }
    const branchCode = holding.branch || "";
    const branchKey = branchCode || "ejemplar";
    const library = libraries.get(code);
    if (!library.branches.has(branchKey)) {
      library.branches.set(branchKey, {
        name: holding.branchName || branchCode || "Ejemplar",
        code: branchCode,
        copies: [],
      });
    }
    library.branches.get(branchKey).copies.push({
      location: [holding.section, holding.edition, holding.addedOn].filter(Boolean).join(" · "),
      callNumber: "",
      barcode: "",
    });
  }
  return [...libraries.values()].map((library) => ({
    ...library,
    branches: [...library.branches.values()],
  }));
}

export function recordFromRow(row) {
  const isbn = row?.isbn ?? "";
  return {
    titn: row.titn,
    title: row.title ?? "",
    authors: row.authors ?? [],
    isbn,
    year: row.year ?? "",
    publisher: row.publisher ?? "",
    series: row.series ?? "",
    edition: row.edition ?? "",
    cover: isbn ? `https://covers.absys.cloud/${isbn.replace(/-/g, "")}` : "",
    permalink: `https://www.katalogoak.euskadi.eus/cgi-bin_q81a/abnetclop?TITN=${String(row.titn).replace(/-\d{1,3}$/, "")}&LANG=es-ES`,
    copies: copiesFrom(row.holdings),
  };
}

function hitFromRow(row) {
  const isbn = row.isbn ?? "";
  return {
    titn: row.titn,
    title: row.title ?? "",
    subtitle: row.subtitle ?? "",
    series: row.series ?? "",
    authors: row.authors ?? [],
    isbn,
    year: row.year ?? "",
    publication: row.publisher ?? "",
    cover: isbn ? `https://covers.absys.cloud/${isbn.replace(/-/g, "")}` : "",
  };
}

function pageNumber(value) {
  const page = Number(value);
  if (!Number.isInteger(page) || page < 1) return 1;
  return page;
}

function pageSizeOf(value, fallback) {
  const size = Number(value);
  if (!Number.isInteger(size) || size < 1) return fallback;
  return Math.min(size, 40);
}

function emptyPage(network, query, page, pageSize) {
  return {
    kind: "empty",
    network,
    total: 0,
    shown: 0,
    results: [],
    query,
    searchedAs: query,
    page,
    pageSize,
    hasNext: false,
    hasPrev: page > 1,
  };
}

export const LOCAL_CATALOGUE = {
  host: "127.0.0.1",
  port: 5432,
  user: "bibliotecas",
  password: "bibliotecas",
  database: "bibliotecas",
};

export function usesHostedCatalogue(env = process.env) {
  return Boolean(env.AMPLIFY_BACKEND_BRANCH_ARN && env.AMPLIFY_DATABASE_HOST);
}

function messageFor(error) {
  const code = error?.code ?? "";
  const text = error?.message ?? "";
  if (usesHostedCatalogue()) {
    if (code === "42P01" || code === "42703" || code === "42883" || /search_catalogue|newest_on|relation "(?:public\.)?(?:records|holdings|authors)"/.test(text)) {
      return "El catálogo no está preparado.";
    }
    return "No se pudo consultar el catálogo.";
  }
  if (code === "ECONNREFUSED") {
    return "El catálogo local no está en marcha en 127.0.0.1:5432.";
  }
  if (code === "28P01") return "El catálogo local rechazó el usuario bibliotecas.";
  if (code === "3D000") return "Falta la base bibliotecas. Créala con make db.";
  if (code === "42883" || code === "42P01" || code === "42703" || /search_catalogue|newest_on|relation "(?:public\.)?(?:records|holdings|authors)"/.test(text)) {
    return "El catálogo local no está preparado. Créalo con make db.";
  }
  return "No se pudo consultar el catálogo local.";
}

let poolPromise;

function database() {
  if (!poolPromise) {
    poolPromise = openDatabase().catch((error) => {
      poolPromise = undefined;
      throw error;
    });
  }
  return poolPromise;
}

async function openDatabase() {
  if (usesHostedCatalogue()) {
    return new pg.Pool({
      ...(await createDatabaseConnector().pgConfig()),
      max: 4,
      options: "-c search_path=public",
    });
  }
  return new pg.Pool({
    ...LOCAL_CATALOGUE,
    max: 4,
    options: "-c search_path=public",
  });
}

function unwrap(data) {
  const value = Array.isArray(data) ? data[0] : data;
  return {
    total: Number(value?.total ?? 0),
    strong: Number(value?.strong ?? 0),
    rows: Array.isArray(value?.rows) ? value.rows : [],
  };
}

export class DatabaseCatalogue {
  async search(query, networkId = "vitoria", options = {}) {
    const network = placeById(networkId);
    const submitted = query.trim();
    const category = categoryById(options.category)?.id ?? "";
    const sort = sortById(options.sort);
    if (submitted.length < 2 && !category && !sort) {
      throw new CatalogueError("Escribe al menos dos caracteres.", 400);
    }
    const page = pageNumber(options.page);
    const pageSize = pageSizeOf(options.pageSize, 10);
    const data = unwrap(await this.query(submitted, placeIds(network), page, pageSize, category, sort));
    if (!data.total) {
      await this.requireLoaded();
      return { ...emptyPage(network, submitted, page, pageSize), category, sort };
    }
    const start = (page - 1) * pageSize;
    if (!sort && submitted.length >= 2 && page === 1 && (data.total === 1 || data.strong === 1) && data.rows[0]) {
      return {
        kind: "record",
        network,
        record: await this.record(data.rows[0].titn),
        query: submitted,
        searchedAs: submitted,
      };
    }
    const slice = data.rows;
    return {
      kind: "results",
      network,
      category,
      sort,
      total: data.total,
      shown: slice.length,
      from: slice.length ? start + 1 : 0,
      to: slice.length ? start + slice.length : 0,
      page,
      pageSize,
      hasNext: start + slice.length < data.total,
      hasPrev: page > 1,
      scanned: data.total,
      scanNote: "",
      query: submitted,
      searchedAs: submitted,
      results: slice.map((row) => ({ ...hitFromRow(row), addedOn: row.added_on ?? "" })),
    };
  }

  async record(titn) {
    const id = String(titn ?? "").replace(/^0+(?=\d)/, "");
    if (!/^\d{1,12}(?:-\d{1,3})?$/.test(id)) throw new CatalogueError("El identificador del registro no es válido.", 400);
    const data = await this.one(
      `select
         r.titn,
         r.title,
         r.series,
         r.publisher,
         r.year,
         r.edition,
         r.isbn,
         coalesce((
           select array_agg(a.name order by credit.position)
           from public.record_authors credit
           join public.authors a on a.id = credit.author_id
           where credit.record_titn = r.titn
         ), array[]::text[]) as authors,
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'library', lib.id,
             'libraryName', lib.name,
             'branch', loc.branch,
             'branchName', loc.name,
             'section', h.section,
             'edition', edition.edition,
             'addedOn', to_char(h.added_on, 'YYYY-MM-DD')
           ) order by loc.name, edition.titn, h.position)
           from public.holdings h
           join public.records edition on edition.titn = h.record_titn
           join public.locations loc on loc.id = h.location_id
           join public.libraries lib on lib.id = loc.library_id
           where public.catalogue_isbn_key(edition.isbn, edition.titn)
               = public.catalogue_isbn_key(r.isbn, r.titn)
         ), '[]'::jsonb) as holdings
       from public.records r
       where r.titn = $1`,
      [id],
    );
    if (!data) throw new CatalogueError("El catálogo local no tiene ese registro.", 404);
    return recordFromRow(data);
  }

  async query(term, places, page, pageSize, category = "", sort = "") {
    const data = await this.one(
      "select public.search_catalogue($1, $2, $3, $4, $5, $6) as result",
      [term, places, page, pageSize, category, sort],
    );
    return data?.result;
  }

  async requireLoaded() {
    const data = await this.one("select count(*)::int as n from public.records");
    if (!data?.n) {
      throw new CatalogueError("El catálogo local no tiene registros. Importa el volcado con make import DUMP=…", 503);
    }
  }

  async one(sql, params) {
    try {
      const result = await (await database()).query(sql, params);
      return result.rows[0] ?? null;
    } catch (error) {
      console.error(error);
      throw new CatalogueError(messageFor(error), error.code === "ECONNREFUSED" ? 503 : 502);
    }
  }
}
