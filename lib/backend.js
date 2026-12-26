import { createClient } from "@aws-amplifygen3/backend-client-js";

let client;

export function backendConfig() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

export function backend() {
  const config = backendConfig();
  if (!config) return null;
  if (!client) {
    client = createClient(config.url, config.key, {
      auth: { locale: "es" },
    });
  }
  return client;
}
