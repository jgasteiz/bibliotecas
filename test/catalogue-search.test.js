import assert from "node:assert/strict";
import test from "node:test";
import { matchRank } from "../lib/catalogue.js";

const query = "Érase una vez en Francia";

test("an unaccented volume counts as the same title", () => {
  assert.equal(matchRank({ title: "Erase una vez en Francia", series: "" }, query), 0);
  assert.equal(matchRank({ title: "Érase una vez en Francia", series: "" }, query), 0);
});

test("a different title stays a weak match", () => {
  assert.equal(matchRank({ title: "Il était une fois en France", series: "" }, query), 2);
});
