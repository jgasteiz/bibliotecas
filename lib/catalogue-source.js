import { apiModeEnabled } from "./api-mode.js";
import { CatalogueClient } from "./catalogue.js";
import { DatabaseCatalogue } from "./catalogue-db.js";

export async function openCatalogue() {
  return (await apiModeEnabled()) ? new CatalogueClient() : new DatabaseCatalogue();
}
