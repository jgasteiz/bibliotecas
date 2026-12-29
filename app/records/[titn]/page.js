import { CatalogueError, NETWORKS } from "../../../lib/catalogue.js";
import { openCatalogue } from "../../../lib/catalogue-source.js";
import { RecordView } from "../../../components/copies";
import { searchHref } from "../../../lib/routes";

export default async function RecordPage({ params, searchParams }) {
  const { titn } = await params;
  const queryParams = await searchParams;
  const query = String(queryParams.q ?? "");
  const networkId = queryParams.network === "all" ? "all" : "vitoria";
  const network = NETWORKS.find((item) => item.id === networkId) ?? NETWORKS[0];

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
      backHref={query ? searchHref(query, networkId, queryParams.page) : ""}
    />
  );
}
