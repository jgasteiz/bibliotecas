import assert from "node:assert/strict";
import test from "node:test";
import { expandVolumeRecords, orderByIsbn } from "../lib/volumes.js";

const thorgal = {
  titn: "1358247",
  title: "Thorgal",
  isbn: "978-84-679-3818-0",
  isbns: [
    { isbn: "978-84-679-3818-0", qualifier: "(v.1)", volume: "1" },
    { isbn: "978-84-679-4015-2", qualifier: "(v.2)", volume: "2" },
    { isbn: "978-84-679-4893-6", qualifier: "(v.8)", volume: "8" },
  ],
  holdings: [
    { library: "Gasteiz-Udalaren Liburutegi Sarea", branch: "Salburua (helduak)", callNumber: "C THO van 1", extension: "t.1", barcode: "10027672" },
    { library: "Gasteiz-Udalaren Liburutegi Sarea", branch: "Salburua (helduak)", callNumber: "C THO van 2", extension: "t.2", barcode: "10027719" },
    { library: "Gasteiz-Udalaren Liburutegi Sarea", branch: "Salburua (helduak)", callNumber: "C THO van 8", extension: "", barcode: "10102456" },
    { library: "Donostia-Udal Liburutegiak", branch: "Liburutegi Nagusia", callNumber: "Ce THO", extension: "", barcode: "9572640" },
  ],
};

test("a live integral becomes one record per volume ISBN", () => {
  const rows = expandVolumeRecords(thorgal);
  assert.deepEqual(rows.map((row) => [row.titn, row.isbn]), [
    ["1358247-1", "978-84-679-3818-0"],
    ["1358247-2", "978-84-679-4015-2"],
    ["1358247-8", "978-84-679-4893-6"],
  ]);
  assert.deepEqual(rows[0].holdings.map((holding) => holding.barcode), ["10027672", "9572640"]);
  assert.deepEqual(rows[1].holdings.map((holding) => holding.barcode), ["10027719", "9572640"]);
  assert.deepEqual(rows[2].holdings.map((holding) => holding.barcode), ["10102456", "9572640"]);
});

test("the searched ISBN leads the volume list", () => {
  const rows = orderByIsbn(expandVolumeRecords(thorgal), "9788467940152");
  assert.equal(rows[0].titn, "1358247-2");
  assert.equal(rows[1].titn, "1358247-1");
  assert.equal(rows[2].titn, "1358247-8");
});

test("a record without two volume ISBNs stays one record", () => {
  const row = { titn: "4", title: "El perrito", isbn: "84-243-3076-5", isbns: [{ isbn: "84-243-3076-5", qualifier: "" }], holdings: [] };
  assert.equal(expandVolumeRecords(row)[0], row);
});
