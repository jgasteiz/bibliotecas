import { CatalogueError } from "../../../lib/catalogue.js";
import { openCatalogue } from "../../../lib/catalogue-source.js";

export async function GET(request) {
  const url = new URL(request.url);
  try {
    const page = await (await openCatalogue()).search(
      url.searchParams.get("q") ?? "",
      url.searchParams.get("network") ?? "vitoria",
      { page: url.searchParams.get("page"), pageSize: url.searchParams.get("pageSize") },
    );
    return Response.json(page);
  } catch (error) {
    const status = error instanceof CatalogueError ? error.status : 500;
    const message = error instanceof CatalogueError ? error.message : "Error interno.";
    return Response.json({ error: message }, { status });
  }
}
