import { Z3950Client } from "./z3950.js";

const PRESENT_BATCH = 10;
export const PAGE_SIZE = 10;
export const MCP_PAGE_SIZE = 40;
const MAX_PAGE_SIZE = 40;
const SCAN_LIMIT = 40;
const MAX_SCAN = 80;
const TITLE_USE = 4;
const ISBN_USE = 7;
const KEYWORD_USE = 1016;
const LOCAL_LIBRARIES = [
  "Gasteiz-Udalaren Liburutegi Sarea",
  "Gasteiz-Arabako Foru Aldundia",
];
const LIBRARY_NAMES = {
  "Gasteiz-Udalaren Liburutegi Sarea": "Vitoria-Red de Bibliotecas Municipales",
  "Gasteiz-Arabako Foru Aldundia": "Vitoria-Diputación Foral de Álava",
};

export const NETWORKS = [
  {
    id: "vitoria",
    label: "Vitoria-Gasteiz",
    libraries: LOCAL_LIBRARIES.map((name) => LIBRARY_NAMES[name]),
  },
  {
    id: "all",
    label: "Toda Euskadi",
    libraries: [],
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

function isLocal(record) {
  return record.holdings.some((holding) => LOCAL_LIBRARIES.includes(holding.library));
}

// The catalogue index treats "Erase" and "Érase" as the same title. Ranking
// has to do the same, or one accented hit hides the other volumes.
function fold(value) {
  return value.toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "");
}

function includesQuery(value, query) {
  return fold(value).includes(fold(query));
}

export function matchRank(record, query) {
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

function normalizePage(value) {
  const page = Number(value);
  if (!Number.isInteger(page) || page < 1) return 1;
  return page;
}

function normalizePageSize(value, fallback = PAGE_SIZE) {
  const size = Number(value);
  if (!Number.isInteger(size) || size < 1) return fallback;
  return Math.min(size, MAX_PAGE_SIZE);
}

function scanDepth(page, pageSize) {
  const window = Math.ceil((page * pageSize) / SCAN_LIMIT) * SCAN_LIMIT;
  return Math.min(MAX_SCAN, Math.max(SCAN_LIMIT, window));
}

function scanNote(titleTotal, keywordTotal, depth, ranked, query, pageSize) {
  const titleCut = titleTotal > depth;
  const keywordCut = keywordTotal > depth;
  if (!titleCut && !keywordCut) return "";
  const visible = ranked.slice(0, pageSize);
  const titlesFillPage = !titleCut
    && visible.length === pageSize
    && visible.every((record) => matchRank(record, query) === 0);
  if (titlesFillPage) return "";
  return `Revisados los ${depth} primeros aciertos de título y de palabra clave.`;
}

function hasNextPage({ ranked, start, shown, cut, depth }) {
  if (ranked.length > start + shown) return true;
  return cut && depth < MAX_SCAN && shown > 0;
}

function resultPage({ network, query, searchedAs, ranked, page, pageSize, scanned, note, cut, depth }) {
  const start = (page - 1) * pageSize;
  const slice = ranked.slice(start, start + pageSize);
  return {
    kind: "results",
    network,
    total: ranked.length,
    shown: slice.length,
    from: slice.length ? start + 1 : 0,
    to: slice.length ? start + slice.length : 0,
    page,
    pageSize,
    hasNext: hasNextPage({ ranked, start, shown: slice.length, cut, depth }),
    hasPrev: page > 1,
    scanned,
    scanNote: note,
    query,
    searchedAs,
    results: slice.map(toHit),
  };
}

function emptyPage(network, query, searchedAs, page, pageSize) {
  return {
    kind: "empty",
    network,
    total: 0,
    shown: 0,
    results: [],
    query,
    searchedAs,
    page,
    pageSize,
    hasNext: false,
    hasPrev: page > 1,
  };
}

async function presentUpTo(client, total, limit) {
  const scanned = Math.min(total, limit);
  const records = [];
  for (let start = 1; start <= scanned; start += PRESENT_BATCH) {
    records.push(...await client.present(start, Math.min(PRESENT_BATCH, scanned - start + 1)));
  }
  return { records, scanned };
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
  async search(query, networkId = "vitoria", options = {}) {
    const network = NETWORKS.find((item) => item.id === networkId) ?? NETWORKS[0];
    const submitted = query.trim();
    if (submitted.length < 2) throw new CatalogueError("Escribe al menos dos caracteres.", 400);
    const page = normalizePage(options.page);
    const pageSize = normalizePageSize(options.pageSize);
    if (looksLikeIsbn(submitted)) return this.searchIsbn(network, submitted, page, pageSize);
    return this.searchText(network, submitted, page, pageSize);
  }

  async searchIsbn(network, submitted, page, pageSize) {
    const attempts = isbnAttempts(submitted);
    const depth = scanDepth(page, pageSize);
    return withClient(async (client) => {
      let total = 0;
      let searchedAs = attempts[0];
      for (const attempt of attempts) {
        total = await client.search(ISBN_USE, attempt);
        searchedAs = attempt;
        if (total) break;
      }
      if (!total) return emptyPage(network, submitted, searchedAs, page, pageSize);

      const presented = await presentUpTo(client, total, network.libraries.length ? depth : Math.min(total, depth));
      const found = network.libraries.length ? presented.records.filter(isLocal) : presented.records;
      if (!found.length) return emptyPage(network, submitted, searchedAs, page, pageSize);
      if (page === 1 && found.length === 1 && total === 1) {
        return { kind: "record", network, record: toRecord(found[0]), query: submitted, searchedAs };
      }
      const cut = total > presented.scanned;
      return resultPage({
        network,
        query: submitted,
        searchedAs,
        ranked: found,
        page,
        pageSize,
        scanned: presented.scanned,
        note: cut ? `Revisados los ${presented.scanned} primeros de ${total}.` : "",
        cut,
        depth,
      });
    });
  }

  async searchText(network, submitted, page, pageSize) {
    const depth = scanDepth(page, pageSize);
    const keep = (record) => !network.libraries.length || isLocal(record);
    return withClient(async (client) => {
      const titleTotal = await client.search(TITLE_USE, submitted);
      const titlePresented = titleTotal
        ? await presentUpTo(client, titleTotal, depth)
        : { records: [], scanned: 0 };
      const keywordTotal = await client.search(KEYWORD_USE, submitted);
      const keywordPresented = keywordTotal
        ? await presentUpTo(client, keywordTotal, depth)
        : { records: [], scanned: 0 };
      const ranked = rankRecords(mergeRecords([
        titlePresented.records.filter(keep),
        keywordPresented.records.filter(keep),
      ]), submitted);
      if (!ranked.length) return emptyPage(network, submitted, submitted, page, pageSize);

      const titleCut = titleTotal > titlePresented.scanned;
      const keywordCut = keywordTotal > keywordPresented.scanned;
      if (page === 1 && !titleCut && !keywordCut) {
        const strong = ranked.filter((record) => matchRank(record, submitted) < 2);
        const only = ranked.length === 1
          ? ranked[0]
          : strong.length === 1 ? strong[0] : null;
        if (only) {
          return { kind: "record", network, record: toRecord(only), query: submitted, searchedAs: submitted };
        }
      } else if (page === 1 && ranked.length === 1) {
        return { kind: "record", network, record: toRecord(ranked[0]), query: submitted, searchedAs: submitted };
      }

      return resultPage({
        network,
        query: submitted,
        searchedAs: submitted,
        ranked,
        page,
        pageSize,
        scanned: titlePresented.scanned + keywordPresented.scanned,
        note: scanNote(titleTotal, keywordTotal, depth, ranked, submitted, pageSize),
        cut: titleCut || keywordCut,
        depth,
      });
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
