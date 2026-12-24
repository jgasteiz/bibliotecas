import {
  createMcpHandler,
  isLegacyRequest,
  WebStandardStreamableHTTPServerTransport,
} from "@modelcontextprotocol/server";
import { createCatalogueServer } from "../../lib/mcp.js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-protocol-version",
  "access-control-max-age": "86400",
};

const modern = createMcpHandler(
  (ctx) => createCatalogueServer(ctx.requestInfo),
  { legacy: "reject", responseMode: "json" },
);

function methodNotAllowed() {
  return Response.json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed." },
    id: null,
  }, { status: 405, headers: { allow: "POST" } });
}

function withCors(response) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS)) headers.set(key, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function legacy(request) {
  if (request.method !== "POST") return methodNotAllowed();
  const server = createCatalogueServer(request);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await Promise.allSettled([transport.close(), server.close()]);
  }
}

async function handle(request) {
  try {
    const response = await isLegacyRequest(request) ? await legacy(request) : await modern.fetch(request);
    return withCors(response);
  } catch (error) {
    console.error(error);
    return withCors(Response.json({
      jsonrpc: "2.0",
      error: { code: -32603, message: "Internal server error" },
      id: null,
    }, { status: 500 }));
  }
}

export function POST(request) {
  return handle(request);
}

export function GET() {
  return withCors(methodNotAllowed());
}

export function DELETE() {
  return withCors(methodNotAllowed());
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...CORS, allow: "POST" } });
}
