"use client";

import { useSearchParams } from "next/navigation";

export function SearchForm({ beta = false }) {
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const network = params.get("network") === "all" ? "all" : "vitoria";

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
          <option value="all">Toda Euskadi</option>
        </select>
        <button type="submit">Buscar</button>
      </div>
      <p className="source">
        {beta
          ? "Beta activo: esta búsqueda lee el catálogo local. No indica si el ejemplar está prestado."
          : "Vitoria-Gasteiz incluye la red municipal y la Diputación Foral de Álava. El catálogo no indica si el ejemplar está prestado."}
      </p>
    </form>
  );
}
