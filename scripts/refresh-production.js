import { createWriteStream } from "node:fs";
import { open, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";
import pg from "pg";
import { importCatalogue } from "./import-catalogue.js";

export const DUMP_URL = "https://www.euskadi.eus/contenidos/ds_recursos_linguisticos/catalogo_bibliotecas_activo/opendata/absysnet_Aq.gz";
export const PRODUCTION_BRANCH_ARN = "arn:aws:amplifygen3:eu-west-1:437435811339:app/bibliotecas-gasteiz/environment/production/branch/production";
const REFRESH_LOCK = 435224135;

export function assertProduction(env = process.env) {
  if (env.AMPLIFY_BACKEND_BRANCH_ARN !== PRODUCTION_BRANCH_ARN) {
    throw new Error("catalogue refresh only runs against the production branch");
  }
  for (const name of ["AMPLIFY_DATABASE_HOST", "AMPLIFY_DATABASE_PORT", "AMPLIFY_DATABASE_NAME"]) {
    if (!env[name]) throw new Error(`${name} is not set`);
  }
}

export async function downloadDump(url, destination, fetchImpl = fetch) {
  const response = await fetchImpl(url, { redirect: "follow" });
  if (!response.ok || !response.body) {
    throw new Error(`dump download failed with ${response.status}`);
  }
  const published = response.headers.get("last-modified") ?? "unknown";
  const expected = Number(response.headers.get("content-length") ?? 0);
  console.error(`dump published ${published}${expected ? `, ${expected} bytes` : ""}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(destination));
  const bytes = (await stat(destination)).size;
  if (expected && bytes !== expected) {
    throw new Error(`dump is ${bytes} bytes after a ${expected} byte download`);
  }
  const header = Buffer.alloc(2);
  const file = await open(destination, "r");
  try {
    await file.read(header, 0, 2, 0);
  } finally {
    await file.close();
  }
  if (header[0] !== 0x1f || header[1] !== 0x8b) throw new Error("dump is not a gzip file");
  return { published, bytes };
}

async function openClient(connector) {
  const config = await connector.pgConfig();
  const client = new pg.Client({
    host: config.host,
    port: config.port,
    user: config.user,
    database: config.database,
    password: await config.password(),
    ssl: config.ssl,
    application_name: "catalogue-refresh",
    keepAlive: true,
  });
  await client.connect();
  await client.query("set statement_timeout = 0");
  return client;
}

export async function refreshProduction({ url = DUMP_URL, destination, fetchImpl, connector } = {}) {
  assertProduction();
  const dumpPath = destination ?? join(tmpdir(), "absysnet_Aq.gz");
  const database = connector ?? createDatabaseConnector();
  const lock = await openClient(database);
  try {
    const held = await lock.query("select pg_try_advisory_lock($1) as held", [REFRESH_LOCK]);
    if (!held.rows[0].held) {
      console.error("another catalogue refresh holds the lock; leaving the catalogue as it is");
      return 0;
    }
    await downloadDump(url, dumpPath, fetchImpl);
    const count = await importCatalogue(dumpPath, null, () => openClient(database));
    console.error(`loaded ${count} catalogue records`);
    return count;
  } finally {
    await lock.query("select pg_advisory_unlock($1)", [REFRESH_LOCK]).catch(() => {});
    await lock.end().catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await refreshProduction();
  } catch (error) {
    console.error(error.code ? `${error.code}: ${error.message}` : error.message);
    process.exitCode = 1;
  }
}
