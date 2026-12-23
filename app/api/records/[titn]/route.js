import { CatalogueClient, CatalogueError } from "../../../../lib/catalogue.js";

export async function GET(_request, { params }) {
  const { titn } = await params;
  try {
    return Response.json(await new CatalogueClient().record(titn));
  } catch (error) {
    const status = error instanceof CatalogueError ? error.status : 500;
    const message = error instanceof CatalogueError ? error.message : "Error interno.";
    return Response.json({ error: message }, { status });
  }
}
