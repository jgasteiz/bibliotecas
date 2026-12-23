import { request as httpsRequest } from "node:https";

const COVER_REFERER = "https://www.katalogoak.euskadi.eus/";

function coverRequest(isbn) {
  return new Promise((resolve, reject) => {
    const req = httpsRequest(`https://covers.absys.cloud/${isbn}`, {
      family: 4,
      timeout: 15_000,
      headers: {
        referer: COVER_REFERER,
        "user-agent": "Mozilla/5.0",
        accept: "image/jpeg,image/*,*/*;q=0.8",
      },
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({
        status: response.statusCode ?? 0,
        type: response.headers["content-type"] || "image/jpeg",
        body: Buffer.concat(chunks),
      }));
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

export async function GET(_request, { params }) {
  const { isbn } = await params;
  const compact = String(isbn ?? "").replace(/-/g, "");
  if (!/^(?:\d{9}[\dXx]|\d{13})$/.test(compact)) {
    return new Response("ISBN no válido.", { status: 400 });
  }

  const upstream = await coverRequest(compact);
  if (upstream.status !== 200 || upstream.body.length < 2000) {
    return new Response(null, { status: 404 });
  }

  return new Response(upstream.body, {
    headers: {
      "content-type": upstream.type,
      "cache-control": "public, max-age=86400",
    },
  });
}
