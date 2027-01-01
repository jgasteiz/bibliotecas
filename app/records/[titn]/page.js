import { CatalogueError } from "../../../lib/catalogue.js";
import { apiModeEnabled } from "../../../lib/api-mode.js";
import { placeById } from "../../../lib/locations.js";
import { openCatalogue } from "../../../lib/catalogue-source.js";
import { RecordView } from "../../../components/copies";
import { searchHref, searchSelection } from "../../../lib/routes";

function backHref(queryParams, query, network) {
  if (queryParams.from === "novedades") {
    return searchHref("", "vitoria", queryParams.page, { category: queryParams.categoria, sort: "novedades" });
  }
  const filters = searchSelection(queryParams);
  if (query || filters.category || filters.sort) return searchHref(query, network.id, queryParams.page, filters);
  return "";
}

export default async function RecordPage({ params, searchParams }) {
  const { titn } = await params;
  const queryParams = await searchParams;
  const query = String(queryParams.q ?? "");
  const network = placeById(queryParams.network);

  let record;
  try {
    record = await (await openCatalogue()).record(titn);
  } catch (error) {
    const message = error instanceof CatalogueError ? error.message : "No se pudo abrir el registro.";
    return <p className="error">{message}</p>;
  }

  return (
    <RecordView
      record={record}
      network={network}
      backHref={backHref(queryParams, query, network)}
      apiMode={await apiModeEnabled()}
    />
  );
}
