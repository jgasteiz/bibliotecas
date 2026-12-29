import { redirect } from "next/navigation";
import { CatalogueError, NETWORKS, PAGE_SIZE } from "../../lib/catalogue.js";
import { openCatalogue } from "../../lib/catalogue-source.js";
import { ResultList } from "../../components/copies";
import { recordHref } from "../../lib/routes";

export default async function SearchPage({ searchParams }) {
  const params = await searchParams;
  const query = String(params.q ?? "").trim();
  const network = params.network === "all" ? "all" : "vitoria";
  if (query.length < 2) {
    return <p className="empty">Escribe al menos dos caracteres.</p>;
  }

  let page;
  try {
    page = await (await openCatalogue()).search(query, network, { page: params.page, pageSize: PAGE_SIZE });
  } catch (error) {
    const message = error instanceof CatalogueError ? error.message : "No se pudo consultar el catálogo.";
    return <p className="error">{message}</p>;
  }

  if (page.kind === "record") redirect(recordHref(page.record.titn, query, network));
  if (page.kind === "empty") {
    const wider = network === "vitoria" ? " Prueba en Toda Euskadi si la edición está en otro centro." : "";
    const label = NETWORKS.find((item) => item.id === network)?.label ?? "el catálogo";
    return <p className="empty">Ningún registro para “{query}” en {label}.{wider}</p>;
  }
  return <ResultList page={page} />;
}
