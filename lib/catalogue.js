import { Z3950Client } from "./z3950.js";

const PAGE_SIZE = 10;
const MUNICIPAL_SCAN = 40;
const MUNICIPAL_LIBRARY = "Gasteiz-Udalaren Liburutegi Sarea";
const LIBRARY_NAMES = {
  [MUNICIPAL_LIBRARY]: "Vitoria-Red de Bibliotecas Municipales",
  "Gasteiz-Arabako Foru Aldundia": "Vitoria-Diputación Foral de Álava",
};

export const NETWORKS = [
  {
    id: "vitoria",
    label: "la red municipal de Vitoria-Gasteiz",
    subcat: "ARA/A0039",
    library: "Vitoria-Red de Bibliotecas Municipales",
  },
  {
    id: "all",
    label: "Toda Euskadi",
    subcat: "",
    library: "",
  },
];

const ISBN_RE = /^(97[89][-\s]?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?\d|[\d-]{10,17}[\dxX])$/;

export function looksLikeIsbn(value) {
  const compact = value.replace(/[-\s]/g, "");
  return ISBN_RE.test(value.trim()) && (compact.length === 10 || compact.length === 13);
}

export function isbnAttempts(value) {
  const trimmed = value.trim();
  const compact = trimmed.replace(/[-\s]/g, "");
  const attempts = [];
  const add = (item) => {
    if (item && !attempts.includes(item)) attempts.push(item);
  };
  if (trimmed.includes("-")) add(trimmed);
  if (/^97[89]\d{10}$/.test(compact)) {
    for (const pattern of [[3, 2, 3, 4, 1], [3, 2, 4, 3, 1], [3, 2, 2, 5, 1], [3, 2, 5, 2, 1]]) {
      let cursor = 0;
      add(pattern.map((size) => {
        const part = compact.slice(cursor, cursor + size);
        cursor += size;
        return part;
      }).join("-"));
    }
  }
  add(compact);
  return attempts;
}

export function coverPath(url) {
  const id = String(url ?? "").match(/(?:covers\.absys\.cloud\/)?([0-9Xx-]{10,17})/)?.[1]?.replace(/-/g, "");
  if (!id || (id.length !== 10 && id.length !== 13)) return "";
  return `/api/covers/${id}`;
}

export class CatalogueError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

function libraryName(name) {
  return LIBRARY_NAMES[name] || name;
}

function isMunicipal(record) {
  return record.holdings.some((holding) => holding.library === MUNICIPAL_LIBRARY);
}

function toRecord(record) {
  const libraries = new Map();
  for (const holding of record.holdings) {
    const name = libraryName(holding.library);
    if (!libraries.has(name)) libraries.set(name, { name, code: holding.library, branches: new Map() });
    const library = libraries.get(name);
    const branch = holding.branch || "Ejemplar";
    if (!library.branches.has(branch)) library.branches.set(branch, { name: branch, copies: [] });
    library.branches.get(branch).copies.push({
      location: holding.location,
      callNumber: holding.callNumber,
      barcode: holding.barcode,
    });
  }
  return {
    titn: record.titn,
    title: record.title,
    authors: record.authors,
    isbn: record.isbn,
    year: record.year,
    publisher: record.publisher,
    edition: record.edition,
    cover: record.isbn ? `https://covers.absys.cloud/${record.isbn.replace(/-/g, "")}` : "",
    permalink: `https://www.katalogoak.euskadi.eus/cgi-bin_q81a/abnetclop?TITN=${record.titn}&LANG=es-ES`,
    copies: [...libraries.values()].map((library) => ({
      ...library,
      branches: [...library.branches.values()],
    })),
  };
}

function toHit(record) {
  return {
    titn: record.titn,
    title: record.title,
    subtitle: "",
    authors: record.authors,
    isbn: record.isbn,
    year: record.year,
    publication: record.publisher,
    cover: record.isbn ? `https://covers.absys.cloud/${record.isbn.replace(/-/g, "")}` : "",
  };
}

async function withClient(work) {
  const client = new Z3950Client();
  try {
    await client.open();
    return await work(client);
  } catch (error) {
    if (error instanceof CatalogueError) throw error;
    throw new CatalogueError("No se pudo conectar con el catálogo de Euskadi.");
  } finally {
    client.close();
  }
}

export class CatalogueClient {
  async search(query, networkId = "vitoria") {
    const network = NETWORKS.find((item) => item.id === networkId) ?? NETWORKS[0];
    const submitted = query.trim();
    if (submitted.length < 2) throw new CatalogueError("Escribe al menos dos caracteres.", 400);
    const isbn = looksLikeIsbn(submitted);
    const attempts = isbn ? isbnAttempts(submitted) : [submitted];

    return withClient(async (client) => {
      let total = 0;
      let searchedAs = attempts[0];
      for (const attempt of attempts) {
        total = await client.search(isbn ? 7 : 4, attempt);
        searchedAs = attempt;
        if (total) break;
      }
      if (!total) return { kind: "empty", network, total: 0, results: [], query: submitted, searchedAs };

      const scanned = network.subcat ? Math.min(total, MUNICIPAL_SCAN) : Math.min(total, PAGE_SIZE);
      const found = [];
      for (let start = 1; start <= scanned && found.length < PAGE_SIZE; start += PAGE_SIZE) {
        const batch = await client.present(start, Math.min(PAGE_SIZE, scanned - start + 1));
        found.push(...(network.subcat ? batch.filter(isMunicipal) : batch));
      }
      const records = found.slice(0, PAGE_SIZE);
      if (!records.length) return { kind: "empty", network, total: 0, results: [], query: submitted, searchedAs };
      if (records.length === 1 && total === 1) {
        return { kind: "record", network, record: toRecord(records[0]), query: submitted, searchedAs };
      }
      return {
        kind: "results",
        network,
        total,
        shown: records.length,
        scanned,
        query: submitted,
        searchedAs,
        results: records.map(toHit),
      };
    });
  }

  async record(titn) {
    if (!/^\d{1,12}$/.test(titn)) throw new CatalogueError("El identificador del registro no es válido.", 400);
    return withClient(async (client) => {
      const total = await client.search(1016, titn);
      if (!total) throw new CatalogueError("El catálogo no devolvió ese registro.", 404);
      const records = await client.present(1, Math.min(total, 5));
      const match = records.find((record) => record.titn === titn.replace(/^0+/, ""));
      if (!match) throw new CatalogueError("El catálogo no devolvió ese registro.", 404);
      return toRecord(match);
    });
  }
}
