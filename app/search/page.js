import { redirect } from "next/navigation";
import { CatalogueError, PAGE_SIZE } from "../../lib/catalogue.js";
import { DatabaseCatalogue } from "../../lib/catalogue-db.js";
import { apiModeEnabled } from "../../lib/api-mode.js";
import { categoryById } from "../../lib/newest.js";
import { placeById } from "../../lib/locations.js";
import { openCatalogue } from "../../lib/catalogue-source.js";
import { ResultList } from "../../components/copies";
import { recordHref, searchHref, searchSelection } from "../../lib/routes";

export default async function SearchPage({ searchParams }) {
  const params = await searchParams;
  const query = String(params.q ?? "").trim();
  const place = placeById(params.network);
  const requested = searchSelection(params);
  const category = categoryById(params.categoria);
  if (params.categoria && !category) {
    redirect(searchHref(query, place.id, params.page, { sort: requested.sort }));
  }

  const apiMode = await apiModeEnabled();
  const filters = apiMode ? { category: "", sort: "" } : requested;
  if (query.length < 2 && !filters.category && !filters.sort) {
    return (
      <p className="empty">
        {apiMode && (requested.category || requested.sort)
          ? "La categoría y las novedades salen del catálogo local. Quita el modo API o escribe al menos dos caracteres."
          : "Escribe al menos dos caracteres, elige una categoría o ordena por novedades."}
      </p>
    );
  }

  let page;
  try {
    const catalogue = apiMode ? await openCatalogue() : new DatabaseCatalogue();
    page = await catalogue.search(query, place.id, { page: params.page, pageSize: PAGE_SIZE, ...filters });
  } catch (error) {
    const message = error instanceof CatalogueError ? error.message : "No se pudo consultar el catálogo.";
    return <p className="error">{message}</p>;
  }

  if (page.kind === "record") redirect(recordHref(page.record.titn, query, place.id, 1, filters));
  if (page.kind === "empty") {
    const scope = [category?.label, place.label].filter(Boolean).join(" en ");
    if (!query) return <p className="empty">Ningún fondo en {scope}.</p>;
    const wider = place.id === "vitoria" ? "" : " Prueba en Vitoria-Gasteiz si el ejemplar está en otra sede.";
    return <p className="empty">Ningún registro para “{query}” en {scope}.{wider}</p>;
  }
  return <ResultList page={page} />;
}
