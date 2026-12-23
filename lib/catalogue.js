import { Agent, fetch as undiciFetch } from "undici";

const BASE = "https://www.katalogoak.euskadi.eus";
const SEARCH_PATH = "/cgi-bin_q81a/abnetclop";
const USER_AGENT = "bibliotecas/0.1 (catalogue lookup)";
const MAX_HOPS = 4;
const TIMEOUT_MS = 25_000;
const agent = new Agent({ connect: { family: 4, timeout: TIMEOUT_MS } });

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
    const groups = [
      [3, 2, 3, 4, 1],
      [3, 2, 4, 3, 1],
      [3, 2, 2, 5, 1],
      [3, 2, 5, 2, 1],
    ];
    for (const pattern of groups) {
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

function decodeHtml(value) {
  return value
    .replace(/&#38;|&#x26;/gi, "&")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function clean(value) {
  return decodeHtml(value).replace(/\s+/g, " ").trim().replace(/[/,;:.]+$/, "").trim();
}

function textOf(html) {
  return clean(html.replace(/<[^>]+>/g, " "));
}

function field(html, className) {
  const match = html.match(new RegExp(`class="${className}"[^>]*>([^<]*)`, "i"));
  return match ? clean(match[1]) : "";
}

function fields(html, className) {
  return [...html.matchAll(new RegExp(`class="${className}"[^>]*>([^<]+)`, "gi"))]
    .map((match) => clean(match[1]))
    .filter(Boolean);
}

function refreshUrl(html) {
  const match = html.match(/http-equiv="Refresh"[^>]*URL=([^"\s>]+)/i);
  if (!match) return "";
  const target = decodeHtml(match[1]);
  return target.startsWith("http") ? target : new URL(target, BASE).toString();
}

function availabilityKind(status) {
  const value = status.toLocaleLowerCase("es");
  if (value === "disponible") return "available";
  if (value.startsWith("prestado")) return "loaned";
  if (value.startsWith("en proceso")) return "pending";
  return "unavailable";
}

class CatalogueError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

export class CatalogueClient {
  constructor() {
    this.cookies = new Map();
  }

  async request(url, { method = "GET", body = null } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
      const response = await undiciFetch(url, {
        method,
        body,
        dispatcher: agent,
        signal: controller.signal,
        redirect: "manual",
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml",
          ...(cookie ? { cookie } : {}),
          ...(body ? { "content-type": "application/x-www-form-urlencoded" } : {}),
        },
      });
      const setCookies = typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : [response.headers.get("set-cookie")].filter(Boolean);
      for (const header of setCookies) {
        const [pair] = header.split(";");
        const separator = pair.indexOf("=");
        if (separator > 0) {
          this.cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
        }
      }
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) throw new CatalogueError("El catálogo redirigió sin destino.");
        return this.request(new URL(location, url).toString());
      }
      if (!response.ok) {
        throw new CatalogueError(`El catálogo respondió ${response.status}.`);
      }
      const buffer = await response.arrayBuffer();
      return new TextDecoder("iso-8859-1").decode(buffer);
    } catch (error) {
      if (error instanceof CatalogueError) throw error;
      if (error.name === "AbortError") {
        throw new CatalogueError("El catálogo tardó demasiado en responder.");
      }
      console.error("catalogue request failed", error.cause?.code || error.code, error.message);
      throw new CatalogueError("No se pudo conectar con el catálogo de Euskadi.");
    } finally {
      clearTimeout(timer);
    }
  }

  async follow(url) {
    return this.settle(await this.request(url));
  }

  async settle(html) {
    for (let hop = 0; hop < MAX_HOPS; hop += 1) {
      const next = refreshUrl(html);
      if (!next) return html;
      html = await this.request(next);
    }
    throw new CatalogueError("El catálogo no terminó de cargar la consulta.");
  }

  async submit(url, params) {
    return this.settle(await this.request(url, {
      method: "POST",
      body: new URLSearchParams(params).toString(),
    }));
  }

  async session(subcat) {
    const html = await this.follow(`${BASE}${SEARCH_PATH}?ACC=101&LANG=es-ES`);
    const action = html.match(/<form[^>]*action="([^"]+)"[^>]*id="subform"/i)?.[1]
      ?? html.match(/<form[^>]*id="subform"[^>]*action="([^"]+)"/i)?.[1];
    if (!action) throw new CatalogueError("El catálogo no abrió una sesión de consulta.");
    const sessionUrl = new URL(decodeHtml(action), BASE).toString();
    if (subcat) await this.submit(sessionUrl, { ACC: "101", xindbt: "", subcat });
    return sessionUrl;
  }

  async search(query, networkId = "vitoria") {
    const network = NETWORKS.find((item) => item.id === networkId) ?? NETWORKS[0];
    const submitted = query.trim();
    if (submitted.length < 2) {
      throw new CatalogueError("Escribe al menos dos caracteres.", 400);
    }

    const attempts = looksLikeIsbn(submitted) ? isbnAttempts(submitted) : [submitted];

    const sessionUrl = await this.session(network.subcat);
    let last = null;
    for (const attempt of attempts) {
      const html = await this.submit(sessionUrl, {
        ACC: "131",
        START: "1",
        FORM: "1",
        xindbt: "",
        xmismo: "on",
        FORM_DIGITAL: "9",
        xsface: "on",
        xsqf01: attempt,
      });
      const page = parsePage(html, network);
      page.query = submitted;
      page.searchedAs = attempt;
      last = page;
      if (page.kind !== "empty") return page;
    }
    return last;
  }

  async record(titn) {
    if (!/^\d{1,12}$/.test(titn)) {
      throw new CatalogueError("El identificador del registro no es válido.", 400);
    }
    const html = await this.follow(
      `${BASE}${SEARCH_PATH}?${new URLSearchParams({ TITN: titn, LANG: "es-ES" })}`,
    );
    const record = parseRecord(html);
    if (!record) throw new CatalogueError("El catálogo no devolvió ese registro.", 404);
    return record;
  }
}

function parsePage(html, network) {
  if (html.includes('class="noDocs"') || !html.includes("c-docs_unit")) {
    const record = parseRecord(html);
    if (record) return { kind: "record", network, record };
    return { kind: "empty", network, total: 0, results: [] };
  }

  const totalMatch = html.match(/de\s+(\d+)\s*<span[^>]*>\s*resultados/i);
  const units = html.split(/<li[^>]*class="[^"]*c-docs_unit/).slice(1);
  return {
    kind: "results",
    network,
    total: totalMatch ? Number(totalMatch[1]) : units.length,
    shown: units.length,
    results: units.map(parseHit).filter((hit) => hit.titn),
  };
}

function parseHit(html) {
  return {
    titn: field(html, "js-TITN"),
    title: clean(field(html, "c-docs_title[^\"]*") || field(html, "js-T245")),
    subtitle: field(html, "c-docs_titleRest[^\"]*"),
    authors: fields(html, "c-docs_author[^\"]*"),
    isbn: field(html, "js-T020a") || field(html, "js-nisbn"),
    year: field(html, "js-FEPU"),
    publication: field(html, "js-T260ab") || field(html, "js-nedit"),
    cover: coverUrl(html),
  };
}

function parseRecord(html) {
  const titn = field(html, "js-TITN");
  const title = field(html, "doc_title[^\"]*");
  if (!titn || !title) return null;

  const details = [...html.matchAll(/<dl>\s*<dt>([^<]+)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi)]
    .map((match) => ({ label: clean(match[1]), value: textOf(match[2]) }))
    .filter((item) => item.label && item.value);

  return {
    titn,
    title,
    authors: [textOf(html.match(/<p class="doc_author">([\s\S]*?)<\/p>/i)?.[1] ?? "")].filter(Boolean),
    isbn: details.find((item) => item.label === "ISBN")?.value || field(html, "js-nisbn"),
    year: details.find((item) => item.label === "Año")?.value || field(html, "js-FEPU"),
    publisher: details.find((item) => item.label === "Editorial")?.value || field(html, "js-nedit"),
    edition: details.find((item) => item.label === "Edición")?.value,
    cover: coverUrl(html),
    permalink: `${BASE}${SEARCH_PATH}?TITN=${titn}&LANG=es-ES`,
    copies: parseCopies(html),
  };
}

function coverUrl(html) {
  const match = html.match(/https:\/\/covers\.absys\.cloud\/[0-9Xx-]+/);
  return match ? match[0] : "";
}

export function coverPath(url) {
  const id = String(url ?? "").match(/covers\.absys\.cloud\/([0-9Xx-]+)/)?.[1]?.replace(/-/g, "");
  if (!id || (id.length !== 10 && id.length !== 13)) return "";
  return `/api/covers/${id}`;
}

function parseCopies(html) {
  const section = html.match(/id="copias"[\s\S]*?id="tab-doc_docu"/i)?.[0] ?? "";
  if (!section) return [];

  const libraries = [];
  const blocks = section.split(/class="copias_bibH/);
  for (const block of blocks.slice(1)) {
    const library = clean(block.match(/<span>([^<]+)<\/span>/)?.[1] ?? "");
    const libraryCode = field(block, "bicobi");
    const branches = [];
    const branchBlocks = block.split(/class="c-accordion_item/);
    for (const branchBlock of branchBlocks.slice(1)) {
      const name = field(branchBlock, "sudesc");
      const copies = [...branchBlock.matchAll(/<tr data-disp="([^"]*)"[\s\S]*?<\/tr>/gi)].map(
        (match) => parseCopy(match[0], match[1]),
      );
      if (name) branches.push({ name, code: field(branchBlock, "sucosu"), copies });
    }
    if (library) libraries.push({ name: library, code: libraryCode, branches });
  }
  return libraries;
}

function parseCopy(row, status) {
  const cells = [...row.matchAll(/<td[\s\S]*?<\/td>/gi)].map((match) => match[0]);
  const callNumberCell = cells[1] ?? "";
  const callNumberSource = callNumberCell.match(/<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? callNumberCell;
  return {
    status: clean(status),
    kind: availabilityKind(status),
    location: textOf(cells[0] ?? "").replace(/^Localización\s*/, ""),
    callNumber: textOf(callNumberSource).replace(/^Signatura\s*/, ""),
    copyType: textOf(cells[2] ?? "").replace(/^Tipo de ejemplar\s*/, ""),
    barcode: textOf(cells[3] ?? "").replace(/^Código de barras\s*/, ""),
    format: textOf(cells[4] ?? "").replace(/^Soporte\s*/, ""),
  };
}

export { CatalogueError };
