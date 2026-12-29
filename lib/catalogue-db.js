import pg from "pg";
import { CatalogueError, NETWORKS } from "./catalogue.js";
import { BRANCH_NAMES, LIBRARY_NAMES } from "./library-names.js";

const VITORIA = NETWORKS.find((network) => network.id === "vitoria") ?? NETWORKS[0];

export function copiesFrom(holdings) {
  const libraries = new Map();
  for (const holding of holdings ?? []) {
    const code = holding.library || "";
    if (!libraries.has(code)) {
      libraries.set(code, {
        name: LIBRARY_NAMES[code] || code || "Sin biblioteca",
        code,
        branches: new Map(),
      });
    }
    const branchCode = holding.branch || "";
    const branchKey = branchCode || "ejemplar";
    const library = libraries.get(code);
    if (!library.branches.has(branchKey)) {
      library.branches.set(branchKey, {
        name: BRANCH_NAMES[`${code}/${branchCode}`] || branchCode || "Ejemplar",
        code: branchCode,
        copies: [],
      });
    }
    library.branches.get(branchKey).copies.push({
      location: [holding.section, holding.addedOn].filter(Boolean).join(" · "),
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
  const details = row?.details ?? {};
  const isbn = details.isbn ?? "";
  return {
    titn: row.titn,
    title: row.title ?? "",
    authors: row.authors ?? [],
    isbn,
    year: details.year ?? "",
    publisher: details.publisher ?? "",
    series: details.series ?? "",
    edition: details.edition ?? "",
    cover: isbn ? `https://covers.absys.cloud/${isbn.replace(/-/g, "")}` : "",
    permalink: `https://www.katalogoak.euskadi.eus/cgi-bin_q81a/abnetclop?TITN=${row.titn}&LANG=es-ES`,
    copies: copiesFrom(details.holdings),
  };
}

function hitFromRow(row) {
  const details = row.details ?? {};
  const isbn = details.isbn ?? "";
  return {
    titn: row.titn,
    title: row.title ?? "",
    subtitle: details.subtitle ?? "",
    series: details.series ?? "",
    authors: row.authors ?? [],
    isbn,
    year: details.year ?? "",
    publication: details.publisher ?? "",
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

export const CATALOGUE_DATABASE_URL = "postgresql://127.0.0.1:5432/bibliotecas";

function messageFor(error) {
  const code = error?.code ?? "";
  const text = error?.message ?? "";
  if (code === "ECONNREFUSED") {
    return "El catálogo local no está en marcha. Abre Postgres.app.";
  }
  if (code === "3D000") return "Falta la base bibliotecas. Créala con make db.";
  if (code === "42883" || code === "42P01" || /search_catalogue|catalogue_records/.test(text)) {
    return "El catálogo local no está preparado. Créalo con make db.";
  }
  return "No se pudo consultar el catálogo local.";
}

let pool;

function database() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: process.env.CATALOGUE_DATABASE_URL || CATALOGUE_DATABASE_URL,
      max: 4,
    });
  }
  return pool;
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
    const network = NETWORKS.find((item) => item.id === networkId) ?? VITORIA;
    const submitted = query.trim();
    if (submitted.length < 2) throw new CatalogueError("Escribe al menos dos caracteres.", 400);
    const page = pageNumber(options.page);
    const pageSize = pageSizeOf(options.pageSize, 10);
    const data = unwrap(await this.query(submitted, network.id, page, pageSize));
    if (!data.total) {
      await this.requireLoaded();
      return emptyPage(network, submitted, page, pageSize);
    }
    const start = (page - 1) * pageSize;
    if (page === 1 && (data.total === 1 || data.strong === 1) && data.rows[0]) {
      return {
        kind: "record",
        network,
        record: recordFromRow(data.rows[0]),
        query: submitted,
        searchedAs: submitted,
      };
    }
    const slice = data.rows;
    return {
      kind: "results",
      network,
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
      results: slice.map(hitFromRow),
    };
  }

  async record(titn) {
    const id = String(titn ?? "").replace(/^0+(?=\d)/, "");
    if (!/^\d{1,12}$/.test(id)) throw new CatalogueError("El identificador del registro no es válido.", 400);
    const data = await this.one(
      "select titn, title, authors, details from public.catalogue_records where titn = $1",
      [id],
    );
    if (!data) throw new CatalogueError("El catálogo local no tiene ese registro.", 404);
    return recordFromRow(data);
  }

  async query(term, network, page, pageSize) {
    const data = await this.one(
      "select public.search_catalogue($1, $2, $3, $4) as result",
      [term, network, page, pageSize],
    );
    return data?.result;
  }

  async requireLoaded() {
    const data = await this.one("select count(*)::int as n from public.catalogue_records");
    if (!data?.n) {
      throw new CatalogueError("El catálogo local no tiene registros. Importa el volcado con make import DUMP=…", 503);
    }
  }

  async one(sql, params) {
    try {
      const result = await database().query(sql, params);
      return result.rows[0] ?? null;
    } catch (error) {
      throw new CatalogueError(messageFor(error), error.code === "ECONNREFUSED" ? 503 : 502);
    }
  }
}
