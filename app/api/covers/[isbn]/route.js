const COVER_REFERER = "https://www.katalogoak.euskadi.eus/";

export async function GET(_request, { params }) {
  const { isbn } = await params;
  const compact = String(isbn ?? "").replace(/-/g, "");
  if (!/^(?:\d{9}[\dXx]|\d{13})$/.test(compact)) {
    return new Response("ISBN no válido.", { status: 400 });
  }

  const upstream = await fetch(`https://covers.absys.cloud/${compact}`, {
    headers: {
      referer: COVER_REFERER,
      "user-agent": "Mozilla/5.0",
      accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    },
    next: { revalidate: 86_400 },
  });
  if (!upstream.ok || !upstream.body) {
    return new Response(null, { status: 404 });
  }
  if (Number(upstream.headers.get("content-length") ?? 99999) < 2000) {
    return new Response(null, { status: 404 });
  }

  return new Response(upstream.body, {
    headers: {
      "content-type": upstream.headers.get("content-type") || "image/jpeg",
      "cache-control": "public, max-age=86400",
    },
  });
}
