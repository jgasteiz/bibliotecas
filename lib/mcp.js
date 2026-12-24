import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { CatalogueClient, CatalogueError, coverPath } from "./catalogue.js";

const INSTRUCTIONS = "Consulta el catálogo de las bibliotecas municipales de Vitoria-Gasteiz y de la red de lectura pública de Euskadi. search_books devuelve hasta 10 coincidencias. Una búsqueda de texto consulta el índice de título y el de palabra clave, revisa los primeros 40 aciertos de cada uno y ordena primero el título, luego la serie. En la red municipal se queda con los que tienen ejemplar municipal. Un nombre de serie puede encontrar un volumen cuyo título está en castellano. Un resultado indica sucursal y signatura, y no dice si el ejemplar está prestado. La portada, cuando existe, es una URL de este mismo sitio.";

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
  const catalogue = new CatalogueClient();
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
      description: "Busca un título, un autor, una serie o un ISBN. La búsqueda de texto consulta título y palabra clave. vitoria deja solo ejemplares de la red municipal de Vitoria-Gasteiz. all devuelve hasta 10 coincidencias de toda Euskadi. Si hay un único acierto relevante, la respuesta ya incluye el registro completo.",
      inputSchema: z.object({
        query: z.string().trim().min(2).describe("Título, autor o ISBN."),
        network: z.enum(["vitoria", "all"]).default("vitoria").describe("vitoria es la red municipal. all es toda Euskadi."),
      }),
      annotations: READ_ONLY,
    },
    async ({ query, network }) => {
      try {
        return ok(expose(await catalogue.search(query, network), origin));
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
        titn: z.string().regex(/^\d{1,12}$/).describe("TITN del registro, como lo devuelve search_books."),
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
