import { categoryById, sortById } from "./newest.js";

function pageParam(page) {
  const number = Number(page);
  return Number.isInteger(number) && number > 1 ? String(number) : "";
}

export function searchSelection(value = {}) {
  return {
    category: categoryById(value.category ?? value.categoria)?.id ?? "",
    sort: sortById(value.sort ?? value.orden),
  };
}

export function searchHref(query, network, page = 1, filters = {}) {
  const selected = searchSelection(filters);
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (network) params.set("network", network);
  if (selected.category) params.set("categoria", selected.category);
  if (selected.sort) params.set("orden", selected.sort);
  const number = pageParam(page);
  if (number) params.set("page", number);
  const text = params.toString();
  return text ? `/search?${text}` : "/search";
}

export function recordHref(titn, query, network, page = 1, filters = {}) {
  const selected = searchSelection(filters);
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (network) params.set("network", network);
  if (selected.category) params.set("categoria", selected.category);
  if (selected.sort) params.set("orden", selected.sort);
  const number = pageParam(page);
  if (number) params.set("page", number);
  const suffix = params.size ? `?${params}` : "";
  return `/records/${titn}${suffix}`;
}
