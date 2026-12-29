import assert from "node:assert/strict";
import test from "node:test";
import { betaFromCookieHeader, BETA_COOKIE } from "../lib/beta.js";
import { copiesFrom, recordFromRow } from "../lib/catalogue-db.js";
import { searchText } from "../lib/marc-dump.js";

test("beta cookie is an exact value", () => {
  assert.equal(betaFromCookieHeader(""), false);
  assert.equal(betaFromCookieHeader(`${BETA_COOKIE}=1`), true);
  assert.equal(betaFromCookieHeader(`other=1; ${BETA_COOKIE}=1; theme=light`), true);
  assert.equal(betaFromCookieHeader(`${BETA_COOKIE}=10`), false);
  assert.equal(betaFromCookieHeader(`not-${BETA_COOKIE}=1`), false);
});

test("a local record hides holdings outside the 26 locations", () => {
  const record = recordFromRow({
    titn: "9",
    title: "Fuera",
    authors: [],
    details: {
      holdings: [
        { library: "A0040", branch: "112", section: "ARC" },
        { library: "B0121", branch: "127", section: "FHA" },
      ],
    },
  });
  assert.equal(record.copies.length, 0);
});

test("a dump row becomes the record shape the pages already render", () => {
  const row = {
    titn: "4",
    title: "El perrito que quería volar",
    authors: ["López Sáinz, Celia (1927-)"],
    details: {
      isbn: "84-243-3076-5",
      year: "1993",
      publisher: "Bilbao : Fher",
      series: "Nave Espacial",
      subtitle: "y otros cuentos",
      holdings: [
        { library: "A0039", branch: "025", section: "FHA", addedOn: "2006-05-23" },
        { library: "A0039", branch: "025", section: "INF", addedOn: "2007-01-02" },
        { library: "A0040", branch: "110", section: "MGO", addedOn: "1994-02-10" },
      ],
    },
  };
  const record = recordFromRow(row);
  assert.equal(record.titn, "4");
  assert.equal(record.isbn, "84-243-3076-5");
  assert.equal(record.cover, "https://covers.absys.cloud/8424330765");
  assert.equal(record.copies[0].name, "Vitoria-Red de Bibliotecas Municipales");
  assert.equal(record.copies[0].branches[0].name, "El Pilar (adultos/as)");
  assert.equal(record.copies[0].branches[0].copies.length, 2);
  assert.equal(record.copies[0].branches[0].copies[0].location, "FHA · 2006-05-23");
  assert.equal(record.copies[0].branches[0].copies[0].callNumber, "");
  assert.equal(record.copies[1].name, "Vitoria-Diputación Foral de Álava");
  assert.equal(searchText(row), "El perrito que quería volar López Sáinz, Celia (1927-) Nave Espacial 84-243-3076-5 y otros cuentos Bilbao : Fher");
});

test("an unknown holding code stays visible", () => {
  const [library] = copiesFrom([{ library: "B0121", branch: "127", section: "FHA" }]);
  assert.equal(library.name, "Güeñes");
  assert.equal(library.branches[0].name, "Biblioteca Municipal de Sodupe");
  assert.equal(library.branches[0].copies[0].location, "FHA");
});
