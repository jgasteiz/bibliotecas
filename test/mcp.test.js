import assert from "node:assert/strict";
import test from "node:test";
import { categoriesPayload, locationsPayload } from "../lib/mcp.js";
import { CATEGORY_RULES } from "../lib/newest.js";
import { LOCATIONS } from "../lib/locations.js";

test("the location tool returns the 26 branches and no aggregate", () => {
  const { locations } = locationsPayload();
  assert.equal(locations.length, 26);
  assert.deepEqual(locations.map((place) => place.id), LOCATIONS.map((place) => place.id));
  assert.equal(locations.some((place) => place.id === "vitoria"), false);
  assert.equal(locations.filter((place) => place.group === "diputacion").length, 2);
  assert.match(locations[0].id, /^A00(?:39|40)\/\d{3}$/);
});

test("the category tool returns the filter ids", () => {
  assert.deepEqual(categoriesPayload().categories, CATEGORY_RULES.map(({ id, label }) => ({ id, label })));
});
