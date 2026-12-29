import assert from "node:assert/strict";
import test from "node:test";
import { BRANCH_NAMES } from "../lib/library-names.js";
import {
  holdingMatches,
  keepLocalRecord,
  LOCATIONS,
  placeById,
  PLACES,
  VITORIA,
} from "../lib/locations.js";

test("the selector is Vitoria-Gasteiz plus the 26 lending locations", () => {
  assert.equal(LOCATIONS.length, 26);
  assert.equal(PLACES.length, 27);
  assert.equal(PLACES[0], VITORIA);
  assert.equal(LOCATIONS.filter((item) => item.group === "municipal").length, 24);
  assert.equal(LOCATIONS.filter((item) => item.group === "diputacion").length, 2);
  assert.deepEqual(
    LOCATIONS.filter((item) => item.library === "A0040").map((item) => item.branch).sort(),
    ["110", "111"],
  );
  assert.equal(new Set(LOCATIONS.map((item) => item.id)).size, 26);
});

test("each location label matches the record page name", () => {
  for (const location of LOCATIONS) {
    assert.equal(BRANCH_NAMES[location.id], location.label);
  }
});

test("a place matches dump codes and the live catalogue names", () => {
  const pilar = placeById("A0039/025");
  const vitoria = placeById("vitoria");
  assert.equal(holdingMatches({ library: "A0039", branch: "025" }, pilar), true);
  assert.equal(holdingMatches({ library: "A0039", branch: "034" }, pilar), false);
  assert.equal(holdingMatches({
    library: "Gasteiz-Udalaren Liburutegi Sarea",
    branch: "Pilar (helduak)",
  }, pilar), true);
  assert.equal(holdingMatches({
    library: "Gasteiz-Arabako Foru Aldundia",
    branch: "Ignacio Aldecoa Kultura Etxea - Helduak",
  }, vitoria), true);
  assert.equal(holdingMatches({ library: "A0040", branch: "112" }, vitoria), false);
  assert.equal(holdingMatches({ library: "B0121", branch: "127" }, vitoria), false);
  assert.equal(placeById("all").id, "vitoria");
  assert.equal(placeById("A0039/112").id, "vitoria");
});

test("import keeps only holdings from the 26 locations", () => {
  const kept = keepLocalRecord({
    titn: "4",
    title: "El perrito",
    libraries: ["A0039", "A0040", "B0121"],
    locations: ["025", "112", "127"],
    details: {
      isbn: "84-243-3076-5",
      holdings: [
        { library: "A0039", branch: "025", section: "FHA" },
        { library: "A0040", branch: "112", section: "ARC" },
        { library: "B0121", branch: "127", section: "FHA" },
        { library: "A0040", branch: "110", section: "MGO" },
      ],
    },
  });
  assert.deepEqual(kept.libraries, ["A0039", "A0040"]);
  assert.deepEqual(kept.locations, ["025", "110"]);
  assert.deepEqual(kept.details.holdings.map((holding) => holding.branch), ["025", "110"]);
  assert.equal(kept.details.isbn, "84-243-3076-5");
  assert.equal(keepLocalRecord({
    titn: "5",
    details: { holdings: [{ library: "A0040", branch: "116", section: "ART" }] },
  }), null);
});
