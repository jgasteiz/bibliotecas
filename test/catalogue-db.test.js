import assert from "node:assert/strict";
import test from "node:test";
import { betaFromCookieHeader, BETA_COOKIE } from "../lib/beta.js";
import { copiesFrom, recordFromRow, usesHostedCatalogue } from "../lib/catalogue-db.js";

test("production beta uses the Amplify database", () => {
  assert.equal(usesHostedCatalogue({
    AMPLIFY_BACKEND_BRANCH_ARN: "arn:aws:amplifygen3:eu-west-1:1:app/bibliotecas-gasteiz/environment/production/branch/production",
    AMPLIFY_DATABASE_HOST: "bibliotecas-gasteiz.db.amplify.app",
  }), true);
  assert.equal(usesHostedCatalogue({}), false);
  assert.equal(usesHostedCatalogue({ AMPLIFY_DATABASE_HOST: "bibliotecas-gasteiz.db.amplify.app" }), false);
});

test("beta cookie is an exact value", () => {
  assert.equal(betaFromCookieHeader(""), false);
  assert.equal(betaFromCookieHeader(`${BETA_COOKIE}=1`), true);
  assert.equal(betaFromCookieHeader(`other=1; ${BETA_COOKIE}=1; theme=light`), true);
  assert.equal(betaFromCookieHeader(`${BETA_COOKIE}=10`), false);
  assert.equal(betaFromCookieHeader(`not-${BETA_COOKIE}=1`), false);
});

test("a relational row becomes the record shape the pages already render", () => {
  const record = recordFromRow({
    titn: "4",
    title: "El perrito que quería volar",
    authors: ["López Sáinz, Celia (1927-)"],
    isbn: "84-243-3076-5",
    year: "1993",
    publisher: "Bilbao : Fher",
    series: "Nave Espacial",
    edition: "",
    holdings: [
      {
        library: "A0039",
        libraryName: "Vitoria-Red de Bibliotecas Municipales",
        branch: "025",
        branchName: "El Pilar (adultos/as)",
        section: "FHA",
        addedOn: "2006-05-23",
      },
      {
        library: "A0039",
        libraryName: "Vitoria-Red de Bibliotecas Municipales",
        branch: "025",
        branchName: "El Pilar (adultos/as)",
        section: "INF",
        addedOn: "2007-01-02",
      },
      {
        library: "A0040",
        libraryName: "Vitoria-Diputación Foral de Álava",
        branch: "110",
        branchName: "Casa de Cultura Ignacio Aldecoa - Adultos",
        section: "MGO",
        addedOn: "1994-02-10",
      },
    ],
  });
  assert.equal(record.titn, "4");
  assert.equal(record.isbn, "84-243-3076-5");
  assert.equal(record.permalink, "https://www.katalogoak.euskadi.eus/cgi-bin_q81a/abnetclop?TITN=4&LANG=es-ES");
  assert.equal(
    recordFromRow({ titn: "1358247-1", title: "Thorgal. Vol. 1", isbn: "978-84-679-3818-0", holdings: [] }).permalink,
    "https://www.katalogoak.euskadi.eus/cgi-bin_q81a/abnetclop?TITN=1358247&LANG=es-ES",
  );
  assert.equal(record.cover, "https://covers.absys.cloud/8424330765");
  assert.equal(record.copies[0].name, "Vitoria-Red de Bibliotecas Municipales");
  assert.equal(record.copies[0].branches[0].name, "El Pilar (adultos/as)");
  assert.equal(record.copies[0].branches[0].copies.length, 2);
  assert.equal(record.copies[0].branches[0].copies[0].location, "FHA · 2006-05-23");
  assert.equal(record.copies[0].branches[0].copies[0].callNumber, "");
  assert.equal(record.copies[1].name, "Vitoria-Diputación Foral de Álava");
});

test("a holding uses the stored location name, and a missing name falls back to the code", () => {
  const [named] = copiesFrom([{
    library: "B0121",
    libraryName: "Güeñes",
    branch: "127",
    branchName: "Biblioteca Municipal de Sodupe",
    section: "FHA",
  }]);
  assert.equal(named.name, "Güeñes");
  assert.equal(named.branches[0].name, "Biblioteca Municipal de Sodupe");
  assert.equal(named.branches[0].copies[0].location, "FHA");

  const [coded] = copiesFrom([{ library: "B0121", branch: "127", section: "FHA" }]);
  assert.equal(coded.name, "B0121");
  assert.equal(coded.branches[0].name, "127");
});
