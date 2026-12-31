import { pathToFileURL } from "node:url";
import pg from "pg";
import { LIBRARY_NAMES } from "../lib/library-names.js";
import { keepLocalRecord, LOCATIONS } from "../lib/locations.js";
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

const VOLUME_TITN = "^[0-9]{1,12}(-[0-9]{1,3})?$";

export async function allowVolumeTitns(client) {
  for (const table of ["catalogue_records", "records", "book_marks"]) {
    const found = await client.query(
      "select 1 from information_schema.tables where table_schema = 'public' and table_name = $1",
      [table],
    );
    if (!found.rowCount) continue;
    await client.query(
      `do $$
       declare constraint_name text;
       begin
         for constraint_name in
           select con.conname
           from pg_constraint con
           join pg_class rel on rel.oid = con.conrelid
           join pg_namespace nsp on nsp.oid = rel.relnamespace
           where nsp.nspname = 'public'
             and rel.relname = '${table}'
             and con.contype = 'c'
             and pg_get_constraintdef(con.oid) ilike '%titn%'
         loop
           execute format('alter table public.${table} drop constraint %I', constraint_name);
         end loop;
       end $$`,
    );
    await client.query(
      `alter table public.${table} add constraint ${table}_titn_check check (titn ~ '${VOLUME_TITN}')`,
    );
  }
}

export async function seedLocations(client) {
  const libraries = [...new Set(LOCATIONS.map((location) => location.library))];
  await client.query(
    `insert into public.libraries (id, name)
     select id, name
     from unnest($1::text[], $2::text[]) as library(id, name)
     on conflict (id) do update set name = excluded.name`,
    [libraries, libraries.map((id) => LIBRARY_NAMES[id])],
  );
  await client.query(
    `insert into public.locations (id, library_id, branch, name)
     select id, library_id, branch, name
     from unnest($1::text[], $2::text[], $3::text[], $4::text[]) as location(id, library_id, branch, name)
     on conflict (id) do update set
       library_id = excluded.library_id,
       branch = excluded.branch,
       name = excluded.name`,
    [
      LOCATIONS.map((location) => location.id),
      LOCATIONS.map((location) => location.library),
      LOCATIONS.map((location) => location.branch),
      LOCATIONS.map((location) => location.label),
    ],
  );
}

export async function refreshCatalogueRelations(connectionString) {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const client = new pg.Client({ connectionString, application_name: "catalogue-refresh" });
  await client.connect();
  try {
    await client.query("set statement_timeout = 0");
    await allowVolumeTitns(client);
    await client.query("begin");
    try {
      await seedLocations(client);
      await client.query("select public.refresh_catalogue_relations()");
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  } finally {
    await client.end();
  }
}

const SESSION_MS = 4 * 60 * 1000;

export async function importCatalogue(dumpPath, connectionString, openClient) {
  if (!connectionString && !openClient) throw new Error("DATABASE_URL is not set");
  const connect = openClient ?? (async () => {
    const client = new pg.Client({ connectionString, application_name: "catalogue-import" });
    await client.connect();
    await client.query("set statement_timeout = 0");
    return client;
  });
  let client = await connect();
  let connectedAt = Date.now();
  const reconnect = async () => {
    await client.end().catch(() => {});
    client = await connect();
    connectedAt = Date.now();
  };
  const refreshSession = async () => {
    if (Date.now() - connectedAt < SESSION_MS) return;
    console.error("refreshing database session");
    await reconnect();
  };
  try {
    await allowVolumeTitns(client);
    await client.query("drop table if exists public.catalogue_records_staging");
    await client.query(`
      create unlogged table public.catalogue_records_staging (
        like public.catalogue_records including defaults including constraints
      )
    `);
    await client.query("alter table public.catalogue_records_staging add primary key (titn)");

    let parsed = 0;
    let skipped = 0;
    let volumes = 0;
    let seen = 0;
    let batch = [];
    for await (const row of readDump(dumpPath)) {
      seen += 1;
      if (seen % 50000 === 0) console.error(`scanned ${seen}`);
      const local = keepLocalRecord(row);
      if (!local) {
        skipped += 1;
        continue;
      }
      if (local.titn.includes("-")) volumes += 1;
      batch.push({ ...local, search_text: searchText(local) });
      if (batch.length < BATCH_SIZE) continue;
      await refreshSession();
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
    if (!parsed) {
      throw new Error(`no holdings in the ${LOCATIONS.length} Vitoria-Gasteiz locations; catalogue_records was left unchanged`);
    }
    if (skipped) console.error(`skipped ${skipped} records outside the ${LOCATIONS.length} Vitoria-Gasteiz locations`);
    if (volumes) console.error(`stored ${volumes} volumes from multi-volume sets`);

    await refreshSession();
    const staged = await client.query("select count(*)::int as n from public.catalogue_records_staging");
    const stagedCount = staged.rows[0].n;
    if (stagedCount !== parsed) console.error(`collapsed ${parsed - stagedCount} repeated titn values`);

    // Commit the load and drop the staging copy before rebuilding relations.
    // Holding both copies plus the old relations exceeds the 1 GB branch limit.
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
    await refreshSession();
    await client.query("drop table if exists public.catalogue_records_staging");
    await client.query("truncate public.records, public.authors cascade");
    await client.query("begin");
    try {
      await seedLocations(client);
      await client.query("select public.refresh_catalogue_relations()");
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
  if (process.argv.includes("--refresh")) {
    try {
      await refreshCatalogueRelations(process.env.DATABASE_URL);
      console.error("refreshed catalogue relations");
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
    return;
  }
  if (!dumpPath) {
    console.error("usage: node scripts/import-catalogue.js <dump.mrc|dump.gz>");
    console.error("       node scripts/import-catalogue.js --refresh");
    console.error("DATABASE_URL must be set. make import uses postgresql://127.0.0.1:5432/bibliotecas.");
    process.exitCode = 1;
    return;
  }
  try {
    const count = await importCatalogue(dumpPath, process.env.DATABASE_URL);
    console.error(`loaded ${count} catalogue records`);
  } catch (error) {
    if (error.code === "ECONNREFUSED") {
      console.error("Could not connect to Postgres on 127.0.0.1:5432. Start it, then run: make db");
    } else if (/catalogue_records/.test(error.message) && /does not exist/.test(error.message)) {
      console.error("catalogue_records is missing. Create it with: make db");
    } else {
      console.error(error.message);
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
