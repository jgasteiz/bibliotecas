import { CatalogueError } from "../../../../lib/catalogue.js";
import { openCatalogue } from "../../../../lib/catalogue-source.js";

export async function GET(_request, { params }) {
  const { titn } = await params;
  try {
    return Response.json(await (await openCatalogue()).record(titn));
  } catch (error) {
    const status = error instanceof CatalogueError ? error.status : 500;
    const message = error instanceof CatalogueError ? error.message : "Error interno.";
    return Response.json({ error: message }, { status });
  }
}
