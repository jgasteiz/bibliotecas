import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { betaFromCookieHeader } from "./beta.js";
import { CatalogueClient, CatalogueError, coverPath, MCP_PAGE_SIZE } from "./catalogue.js";
import { DatabaseCatalogue } from "./catalogue-db.js";
import { PLACES } from "./locations.js";

const PLACE_HELP = PLACES.map((place) => `${place.id} (${place.label})`).join(", ");
const INSTRUCTIONS = "Consulta el catálogo de Vitoria-Gasteiz. search_books devuelve una página de hasta 40 coincidencias. page pide la página siguiente, que revisa más aciertos. Una búsqueda de texto consulta el índice de título y el de palabra clave y ordena primero el título, luego la serie. Un integral con varios ISBN de volumen se devuelve como un registro por volumen. vitoria reúne las 24 sedes municipales y las dos salas de préstamo de la Casa de Cultura Ignacio Aldecoa. Un id de sede, como A0039/025, se queda con esa sede. Un nombre de serie puede encontrar un volumen cuyo título está en castellano. Un resultado indica sucursal y signatura, y no dice si el ejemplar está prestado. La portada, cuando existe, es una URL de este mismo sitio.";

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export function publicOrigin(request) {
  if (!request) return "";
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || "";
  if (!host) {
    try {
      return new URL(request.url).origin;
    } catch {
      return "";
    }
  }
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

function exposeCover(value, origin) {
  const path = coverPath(value.cover);
  return { ...value, cover: path && origin ? `${origin}${path}` : "" };
}

function expose(page, origin) {
  if (page.record) return { ...page, record: exposeCover(page.record, origin) };
  if (page.results) return { ...page, results: page.results.map((hit) => exposeCover(hit, origin)) };
  return page;
}

function cookieHeader(request) {
  const headers = request?.headers;
  if (!headers) return "";
  if (typeof headers.get === "function") return headers.get("cookie") ?? "";
  return headers.cookie ?? headers.Cookie ?? "";
}

function ok(data) {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function fail(error) {
  if (!(error instanceof CatalogueError)) console.error(error);
  const message = error instanceof CatalogueError ? error.message : "No se pudo consultar el catálogo.";
  return { isError: true, content: [{ type: "text", text: message }] };
}

export function createCatalogueServer(request) {
  const origin = publicOrigin(request);
  const catalogue = betaFromCookieHeader(cookieHeader(request))
    ? new DatabaseCatalogue()
    : new CatalogueClient();
  const server = new McpServer(
    { name: "bibliotecas-gasteiz", version: "0.1.0" },
    {
      instructions: INSTRUCTIONS,
      capabilities: { tools: { listChanged: false } },
    },
  );

  server.registerTool(
    "search_books",
    {
      title: "Buscar en el catálogo",
      description: `Busca un título, un autor, una serie o un ISBN. Cada página trae hasta 40 coincidencias. page pide la siguiente y limit puede pedir menos. La búsqueda de texto consulta título y palabra clave y ordena el título antes que la serie. Un integral con varios ISBN de volumen se devuelve como un registro por volumen, y el ISBN buscado va primero. vitoria reúne las 24 sedes municipales y las dos salas de la Casa de Cultura. Un id de sede limita a esa sede. Si la primera página tiene un único acierto relevante, la respuesta ya incluye el registro completo. hasNext indica si conviene pedir la página siguiente. Sedes: ${PLACE_HELP}.`,
      inputSchema: z.object({
        query: z.string().trim().min(2).describe("Título, autor, serie o ISBN."),
        network: z.enum(PLACES.map((place) => place.id)).default("vitoria").describe(`Dónde buscar. ${PLACE_HELP}.`),
        page: z.number().int().min(1).max(10).default(1).describe("Página, desde 1."),
        limit: z.number().int().min(1).max(40).default(MCP_PAGE_SIZE).describe("Resultados de esa página. Por defecto 40."),
      }),
      annotations: READ_ONLY,
    },
    async ({ query, network, page, limit }) => {
      try {
        return ok(expose(await catalogue.search(query, network, {
          page,
          pageSize: limit ?? MCP_PAGE_SIZE,
        }), origin));
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    "get_book",
    {
      title: "Ver un registro",
      description: "Devuelve un registro del catálogo por su TITN, con sucursal y signatura. No indica si el ejemplar está prestado.",
      inputSchema: z.object({
        titn: z.string().regex(/^\d{1,12}(?:-\d{1,3})?$/).describe("TITN del registro, como lo devuelve search_books."),
      }),
      annotations: READ_ONLY,
    },
    async ({ titn }) => {
      try {
        return ok(exposeCover(await catalogue.record(titn), origin));
      } catch (error) {
        return fail(error);
      }
    },
  );

  return server;
}
