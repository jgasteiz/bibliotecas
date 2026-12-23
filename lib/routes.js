export function searchHref(query, network) {
  const params = new URLSearchParams({ q: query, network });
  return `/search?${params}`;
}

export function recordHref(titn, query, network) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (network) params.set("network", network);
  const suffix = params.size ? `?${params}` : "";
  return `/records/${titn}${suffix}`;
}
