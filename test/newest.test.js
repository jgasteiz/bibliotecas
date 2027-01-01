import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CATEGORY_RULES, formatAddedOn } from "../lib/newest.js";
import { recordHref, searchHref } from "../lib/routes.js";

test("search keeps the place, category and newest order", () => {
  assert.equal(searchHref("thorgal", "vitoria"), "/search?q=thorgal&network=vitoria");
  assert.equal(
    searchHref("", "A0039/025", 2, { category: "novelas", sort: "novedades" }),
    "/search?network=A0039%2F025&categoria=novelas&orden=novedades&page=2",
  );
  assert.equal(searchHref("", "vitoria", 1, { sort: "otra" }), "/search?network=vitoria");
});

test("a record link returns to the same filtered search", () => {
  assert.equal(
    recordHref("1750278", "", "A0039/025", 2, { category: "comics", sort: "novedades" }),
    "/records/1750278?network=A0039%2F025&categoria=comics&orden=novedades&page=2",
  );
});

test("the copy date is formatted without shifting the day", () => {
  assert.equal(formatAddedOn("2026-12-30"), "30 dic 2026");
  assert.equal(formatAddedOn("2026-01-02"), "2 ene 2026");
  assert.equal(formatAddedOn(""), "");
});

test("a fresh Amplify database creates the relational tables before altering them", () => {
  const sql = readFileSync(new URL("../migrations/20270101150000_add_newest_catalogue.sql", import.meta.url), "utf8");
  const createAt = sql.search(/create table if not exists public\.records/i);
  const alterAt = sql.search(/alter table public\.records/i);
  assert.ok(createAt >= 0);
  assert.ok(alterAt > createAt);
  for (const table of ["libraries", "locations", "authors", "record_authors", "holdings"]) {
    assert.equal(sql.includes(`create table if not exists public.${table}`), true, table);
  }
});

test("the refresh classifies genres with the same patterns as the page", () => {
  const sql = [
    readFileSync(new URL("../scripts/catalogue-model.sql", import.meta.url), "utf8"),
    readFileSync(new URL("../migrations/20270101150000_add_newest_catalogue.sql", import.meta.url), "utf8"),
  ].join("\n");
  assert.equal(new Set(CATEGORY_RULES.map((rule) => rule.id)).size, CATEGORY_RULES.length);
  for (const rule of CATEGORY_RULES) {
    assert.equal(sql.includes(`'${rule.id}', '${rule.pattern}'`), true, rule.id);
  }
});
