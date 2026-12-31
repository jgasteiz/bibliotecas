"use client";

import { useSearchParams } from "next/navigation";
import { placeById, PLACES } from "../lib/locations.js";

const municipal = PLACES.filter((place) => place.group === "municipal");
const diputacion = PLACES.filter((place) => place.group === "diputacion");

export function SearchForm({ apiMode = false }) {
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const network = placeById(params.get("network")).id;

  return (
    <form className="search" action="/search" key={`${query}:${network}`}>
      <label htmlFor="q">Título, autor, serie o ISBN</label>
      <div className="search-row">
        <input
          id="q"
          name="q"
          defaultValue={query}
          autoComplete="off"
          placeholder="Obabakoak, Atxaga, 978-84-204-1533-8"
          required
          minLength={2}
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
      <p className="source">
        {apiMode
          ? "Vitoria-Gasteiz reúne las 24 sedes municipales y las dos salas de la Casa de Cultura. Modo API: más lento, pero más preciso y fiable. No indica si el ejemplar está prestado."
          : "Vitoria-Gasteiz reúne las 24 sedes municipales y las dos salas de la Casa de Cultura. Esta búsqueda lee el catálogo local y no indica si el ejemplar está prestado."}
      </p>
    </form>
  );
}
