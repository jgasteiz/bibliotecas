"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { placeById, PLACES } from "../lib/locations.js";
import { CATEGORY_RULES, categoryById, sortById } from "../lib/newest.js";

const municipal = PLACES.filter((place) => place.group === "municipal");
const diputacion = PLACES.filter((place) => place.group === "diputacion");

function clearEmpty(event) {
  const form = event.currentTarget;
  for (const name of ["q", "categoria", "orden"]) {
    const field = form.elements.namedItem(name);
    if ((field instanceof HTMLInputElement || field instanceof HTMLSelectElement) && !field.value.trim()) {
      field.disabled = true;
    }
  }
}

function hidesSearch(pathname) {
  return pathname === "/account"
    || pathname.startsWith("/account/")
    || pathname === "/bibliotecas";
}

export function CatalogueSearch({ apiMode = false }) {
  const pathname = usePathname();
  if (hidesSearch(pathname)) return null;
  return (
    <Suspense fallback={<p className="search">Cargando la búsqueda…</p>}>
      <SearchForm apiMode={apiMode} />
    </Suspense>
  );
}

export function SearchForm({ apiMode = false }) {
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const network = placeById(params.get("network")).id;
  const category = categoryById(params.get("categoria"))?.id ?? "";
  const sort = sortById(params.get("orden"));

  return (
    <form className="search" action="/search" onSubmit={clearEmpty} key={`${query}:${network}:${category}:${sort}`}>
      <label htmlFor="q">Título, autor, serie o ISBN</label>
      <div className="search-card">
        <div className="search-row">
          <input
            id="q"
            name="q"
            defaultValue={query}
            autoComplete="off"
            placeholder="Obabakoak, Atxaga, 978-84-204-1533-8"
          />
          <select id="network" name="network" aria-label="Dónde buscar" defaultValue={network}>
            <option value="vitoria">Vitoria-Gasteiz</option>
            <optgroup label="Red municipal">
              {municipal.map((place) => <option key={place.id} value={place.id}>{place.label}</option>)}
            </optgroup>
            <optgroup label="Diputación Foral de Álava">
              {diputacion.map((place) => <option key={place.id} value={place.id}>{place.label}</option>)}
            </optgroup>
          </select>
          <button type="submit">Buscar</button>
        </div>
        {apiMode ? null : (
          <div className="search-options">
            <select name="categoria" aria-label="Categoría" defaultValue={category}>
              <option value="">Todas las categorías</option>
              {CATEGORY_RULES.map((rule) => <option key={rule.id} value={rule.id}>{rule.label}</option>)}
            </select>
            <select name="orden" aria-label="Ordenar" defaultValue={sort}>
              <option value="">Orden por defecto</option>
              <option value="novedades">Novedades primero</option>
            </select>
          </div>
        )}
      </div>
      <p className="source">
        {apiMode
          ? "Vitoria-Gasteiz reúne las 24 sedes municipales y las dos salas de la Casa de Cultura. Modo API: más lento, pero más preciso y fiable. La categoría y el orden por novedades están en el catálogo local."
          : "Vitoria-Gasteiz reúne las 24 sedes municipales y las dos salas de la Casa de Cultura. La categoría y las novedades usan la sede elegida. La fecha es el alta del ejemplar en esa sede."}
      </p>
    </form>
  );
}
