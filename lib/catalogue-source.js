import { betaEnabled } from "./beta.js";
import { CatalogueClient } from "./catalogue.js";
import { DatabaseCatalogue } from "./catalogue-db.js";

export async function openCatalogue() {
  return (await betaEnabled()) ? new DatabaseCatalogue() : new CatalogueClient();
}
