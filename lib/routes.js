function pageParam(page) {
  const number = Number(page);
  return Number.isInteger(number) && number > 1 ? String(number) : "";
}

export function searchHref(query, network, page = 1) {
  const params = new URLSearchParams({ q: query, network });
  const number = pageParam(page);
  if (number) params.set("page", number);
  return `/search?${params}`;
}

export function recordHref(titn, query, network, page = 1) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (network) params.set("network", network);
  const number = pageParam(page);
  if (number) params.set("page", number);
  const suffix = params.size ? `?${params}` : "";
  return `/records/${titn}${suffix}`;
}
