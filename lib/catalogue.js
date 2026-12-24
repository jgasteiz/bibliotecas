import { Z3950Client } from "./z3950.js";

const PAGE_SIZE = 10;
const SCAN_LIMIT = 40;
const TITLE_USE = 4;
const ISBN_USE = 7;
const KEYWORD_USE = 1016;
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

function includesQuery(value, query) {
  return value.toLocaleLowerCase("es").includes(query.toLocaleLowerCase("es"));
}

function matchRank(record, query) {
  if (includesQuery(record.title, query)) return 0;
  if (record.series && includesQuery(record.series, query)) return 1;
  return 2;
}

function rankRecords(records, query) {
  return records
    .map((record, index) => ({ record, index, rank: matchRank(record, query) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((item) => item.record);
}

function scanNote(titleTotal, keywordTotal, ranked, query) {
  const titleCut = titleTotal > SCAN_LIMIT;
  const keywordCut = keywordTotal > SCAN_LIMIT;
  if (!titleCut && !keywordCut) return "";
  const visible = ranked.slice(0, PAGE_SIZE);
  const titlesFillPage = !titleCut
    && visible.length === PAGE_SIZE
    && visible.every((record) => matchRank(record, query) === 0);
  if (titlesFillPage) return "";
  return "Revisados los 40 primeros aciertos de título y de palabra clave.";
}

async function presentUpTo(client, total, limit) {
  const scanned = Math.min(total, limit);
  const records = [];
  for (let start = 1; start <= scanned; start += PAGE_SIZE) {
    records.push(...await client.present(start, Math.min(PAGE_SIZE, scanned - start + 1)));
  }
  return records;
}

function mergeRecords(groups) {
  const seen = new Set();
  const merged = [];
  for (const record of groups.flat()) {
    if (!record.titn || seen.has(record.titn)) continue;
    seen.add(record.titn);
    merged.push(record);
  }
  return merged;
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
    series: record.series ?? "",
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
    series: record.series ?? "",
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
    if (looksLikeIsbn(submitted)) return this.searchIsbn(network, submitted);
    return this.searchText(network, submitted);
  }

  async searchIsbn(network, submitted) {
    const attempts = isbnAttempts(submitted);
    return withClient(async (client) => {
      let total = 0;
      let searchedAs = attempts[0];
      for (const attempt of attempts) {
        total = await client.search(ISBN_USE, attempt);
        searchedAs = attempt;
        if (total) break;
      }
      if (!total) return { kind: "empty", network, total: 0, results: [], query: submitted, searchedAs };

      const scanned = network.subcat ? Math.min(total, SCAN_LIMIT) : Math.min(total, PAGE_SIZE);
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

  async searchText(network, submitted) {
    return withClient(async (client) => {
      const titleTotal = await client.search(TITLE_USE, submitted);
      const titleRecords = titleTotal ? await presentUpTo(client, titleTotal, SCAN_LIMIT) : [];
      const keywordTotal = await client.search(KEYWORD_USE, submitted);
      const keywordRecords = keywordTotal ? await presentUpTo(client, keywordTotal, SCAN_LIMIT) : [];
      const merged = mergeRecords([titleRecords, keywordRecords]);
      const pool = network.subcat ? merged.filter(isMunicipal) : merged;
      const ranked = rankRecords(pool, submitted);
      if (!ranked.length) {
        return { kind: "empty", network, total: 0, results: [], query: submitted, searchedAs: submitted };
      }

      const complete = titleTotal <= SCAN_LIMIT && keywordTotal <= SCAN_LIMIT;
      const strong = ranked.filter((record) => matchRank(record, submitted) < 2);
      const only = ranked.length === 1
        ? ranked[0]
        : (complete && strong.length === 1 ? strong[0] : null);
      if (only) {
        return { kind: "record", network, record: toRecord(only), query: submitted, searchedAs: submitted };
      }

      const records = ranked.slice(0, PAGE_SIZE);
      return {
        kind: "results",
        network,
        total: ranked.length,
        shown: records.length,
        scanned: Math.min(titleTotal, SCAN_LIMIT) + Math.min(keywordTotal, SCAN_LIMIT),
        scanNote: scanNote(titleTotal, keywordTotal, ranked, submitted),
        query: submitted,
        searchedAs: submitted,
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
