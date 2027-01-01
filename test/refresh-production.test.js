import assert from "node:assert/strict";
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
