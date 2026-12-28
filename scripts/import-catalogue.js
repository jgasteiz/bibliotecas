import { pathToFileURL } from "node:url";
import pg from "pg";
import { readDump, searchText } from "../lib/marc-dump.js";

const BATCH_SIZE = 200;
const COLUMNS = ["titn", "title", "authors", "keywords", "genres", "libraries", "locations", "details", "search_text"];
const ARRAY_COLUMNS = new Set(["authors", "keywords", "genres", "libraries", "locations"]);

export function pgTextArray(values) {
  return `{${values.map((value) => `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")}}`;
}

function placeholder(column, index) {
  if (column === "details") return `$${index}::jsonb`;
  if (ARRAY_COLUMNS.has(column)) return `$${index}::text[]`;
  return `$${index}`;
}

function parameter(column, row) {
  if (column === "details") return JSON.stringify(row.details);
  if (ARRAY_COLUMNS.has(column)) return pgTextArray(row[column]);
  return row[column];
}

async function insertBatch(client, rows) {
  const params = [];
  const tuples = rows.map((row) => {
    const values = COLUMNS.map((column) => {
      params.push(parameter(column, row));
      return placeholder(column, params.length);
    });
    return `(${values.join(", ")})`;
  });
  await client.query(
    `insert into public.catalogue_records_staging (${COLUMNS.join(", ")})
     values ${tuples.join(", ")}
     on conflict (titn) do update set
       title = excluded.title,
       authors = excluded.authors,
       keywords = excluded.keywords,
       genres = excluded.genres,
       libraries = excluded.libraries,
       locations = excluded.locations,
       details = excluded.details`,
    params,
  );
}

export async function importCatalogue(dumpPath, connectionString) {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const client = new pg.Client({ connectionString, application_name: "catalogue-import" });
  await client.connect();
  try {
    await client.query("set statement_timeout = 0");
    await client.query("drop table if exists public.catalogue_records_staging");
    await client.query(`
      create unlogged table public.catalogue_records_staging (
        like public.catalogue_records including defaults including constraints
      )
    `);
    await client.query("alter table public.catalogue_records_staging add primary key (titn)");

    let parsed = 0;
    let batch = [];
    for await (const row of readDump(dumpPath)) {
      batch.push({ ...row, search_text: searchText(row) });
      if (batch.length < BATCH_SIZE) continue;
      await insertBatch(client, batch);
      const previous = parsed;
      parsed += batch.length;
      batch = [];
      if (Math.floor(previous / 5000) !== Math.floor(parsed / 5000)) console.error(`parsed ${parsed}`);
    }
    if (batch.length) {
      await insertBatch(client, batch);
      parsed += batch.length;
    }
    if (!parsed) throw new Error("no catalogue records in the file; catalogue_records was left unchanged");

    const staged = await client.query("select count(*)::int as n from public.catalogue_records_staging");
    const stagedCount = staged.rows[0].n;
    if (stagedCount !== parsed) console.error(`collapsed ${parsed - stagedCount} repeated titn values`);

    await client.query("begin");
    try {
      await client.query("truncate public.catalogue_records");
      const inserted = await client.query(`
        insert into public.catalogue_records (${COLUMNS.join(", ")})
        select ${COLUMNS.join(", ")}
        from public.catalogue_records_staging
      `);
      if (inserted.rowCount != null && inserted.rowCount !== stagedCount) {
        throw new Error(`replace wrote ${inserted.rowCount} rows after staging ${stagedCount}`);
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
    return stagedCount;
  } finally {
    await client.query("drop table if exists public.catalogue_records_staging").catch(() => {});
    await client.end();
  }
}

async function main() {
  const dumpPath = process.argv[2];
  if (!dumpPath) {
    console.error("usage: node scripts/import-catalogue.js <dump.mrc|dump.gz>");
    console.error("DATABASE_URL must be set. aws amplifygen3 local db token prints it.");
    process.exitCode = 1;
    return;
  }
  try {
    const count = await importCatalogue(dumpPath, process.env.DATABASE_URL);
    console.error(`loaded ${count} catalogue records`);
  } catch (error) {
    if (error.code === "ECONNREFUSED") {
      console.error("Could not connect. Start the local database with: aws amplifygen3 local run");
    } else if (/catalogue_records/.test(error.message) && /does not exist/.test(error.message)) {
      console.error("catalogue_records is missing. Apply migrations with: aws amplifygen3 local migration apply");
    } else {
      console.error(error.message);
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
