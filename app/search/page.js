import { redirect } from "next/navigation";
import { CatalogueError, PAGE_SIZE } from "../../lib/catalogue.js";
import { placeById } from "../../lib/locations.js";
import { openCatalogue } from "../../lib/catalogue-source.js";
import { ResultList } from "../../components/copies";
import { recordHref } from "../../lib/routes";

export default async function SearchPage({ searchParams }) {
  const params = await searchParams;
  const query = String(params.q ?? "").trim();
  const place = placeById(params.network);
  if (query.length < 2) {
    return <p className="empty">Escribe al menos dos caracteres.</p>;
  }

  let page;
  try {
    page = await (await openCatalogue()).search(query, place.id, { page: params.page, pageSize: PAGE_SIZE });
  } catch (error) {
    const message = error instanceof CatalogueError ? error.message : "No se pudo consultar el catálogo.";
    return <p className="error">{message}</p>;
  }

  if (page.kind === "record") redirect(recordHref(page.record.titn, query, place.id));
  if (page.kind === "empty") {
    const wider = place.id === "vitoria" ? "" : " Prueba en Vitoria-Gasteiz si el ejemplar está en otra sede.";
    return <p className="empty">Ningún registro para “{query}” en {place.label}.{wider}</p>;
  }
  return <ResultList page={page} />;
}
