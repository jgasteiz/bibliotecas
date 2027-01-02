import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { assertProduction, PRODUCTION_BRANCH_ARN } from "../scripts/refresh-production.js";

const production = {
  AMPLIFY_BACKEND_BRANCH_ARN: PRODUCTION_BRANCH_ARN,
  AMPLIFY_DATABASE_HOST: "bibliotecas-gasteiz.db.amplify.app",
  AMPLIFY_DATABASE_PORT: "5432",
  AMPLIFY_DATABASE_NAME: "amplify",
};

test("the scheduled refresh accepts only the production branch", () => {
  assert.equal(PRODUCTION_BRANCH_ARN.endsWith("/environment/production/branch/production"), true);
  assert.doesNotThrow(() => assertProduction(production));
  assert.throws(
    () => assertProduction({ ...production, AMPLIFY_BACKEND_BRANCH_ARN: PRODUCTION_BRANCH_ARN.replace("/production/branch/production", "/preview/branch/source-upload") }),
    /production branch/,
  );
  assert.throws(() => assertProduction({ ...production, AMPLIFY_DATABASE_HOST: "" }), /AMPLIFY_DATABASE_HOST/);
});

test("the load rebuild reads the temporary table and the migration removes the old copy", () => {
  const refresh = readFileSync(new URL("../scripts/refresh-catalogue-relations.sql", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../migrations/20270102210000_drop_catalogue_records.sql", import.meta.url), "utf8");
  const body = refresh.slice(refresh.indexOf("create or replace function"));
  assert.equal(migration.includes(body.trim()), true);
  assert.equal(migration.includes("drop table if exists public.catalogue_records cascade"), true);
  assert.equal(refresh.includes("catalogue_records"), false);
  assert.equal(refresh.includes("from public.catalogue_load"), true);
});
