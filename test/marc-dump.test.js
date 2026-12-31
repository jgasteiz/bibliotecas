import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { parseDumpRecord, parseDumpRecords, parseHolding, readDump, searchText, takeRecords } from "../lib/marc-dump.js";

const fixture = readFileSync(new URL("./fixtures/000004.mrc", import.meta.url));

test("maps a coded holding line", () => {
  assert.deepEqual(parseHolding("BG-BIZ B-B0121 S-127 L-FHA 20060523"), {
    library: "B0121",
    branch: "127",
    section: "FHA",
    territory: "BIZ",
    addedOn: "2006-05-23",
    raw: "BG-BIZ B-B0121 S-127 L-FHA 20060523",
  });
  assert.deepEqual(parseHolding("  BG-VEJ   B-J0021  S-721  L-LGE  20081211 "), {
    library: "J0021",
    branch: "721",
    section: "LGE",
    territory: "VEJ",
    addedOn: "2008-12-11",
    raw: "BG-VEJ B-J0021 S-721 L-LGE 20081211",
  });
  assert.deepEqual(parseHolding("BG-VEJ B-O1000 S-344"), {
    library: "O1000",
    branch: "344",
    section: "",
    territory: "VEJ",
    addedOn: "",
    raw: "BG-VEJ B-O1000 S-344",
  });
  assert.deepEqual(parseHolding("BG-ARA B-A0040 S-110 L-MGO"), {
    library: "A0040",
    branch: "110",
    section: "MGO",
    territory: "ARA",
    addedOn: "",
    raw: "BG-ARA B-A0040 S-110 L-MGO",
  });
  assert.equal(parseHolding("   "), null);
});

test("parses a dump record into catalogue columns", () => {
  const row = parseDumpRecord(fixture);
  assert.equal(row.titn, "4");
  assert.equal(row.title, "El perrito que quería volar");
  assert.match(searchText(row), /López Sáinz/);
  assert.match(searchText(row), /Nave Espacial/);
  assert.deepEqual(row.authors, ["López Sáinz, Celia (1927-)", "Gustavo (1939-)"]);
  assert.deepEqual(row.keywords, []);
  assert.deepEqual(row.genres, []);
  assert.deepEqual(row.libraries, ["B0121", "J0021"]);
  assert.deepEqual(row.locations, ["127", "721"]);
  assert.deepEqual(row.details, {
    isbn: "84-243-3076-5",
    year: "1993",
    language: "spa",
    publisher: "Bilbao : Fher",
    series: "Nave Espacial",
    subtitle: "y otros cuentos",
    timestamp: "20251107:04440700",
    holdings: [
      {
        library: "B0121",
        branch: "127",
        section: "FHA",
        territory: "BIZ",
        addedOn: "2006-05-23",
        raw: "BG-BIZ B-B0121 S-127 L-FHA 20060523",
      },
      {
        library: "J0021",
        branch: "721",
        section: "LGE",
        territory: "VEJ",
        addedOn: "2008-12-11",
        raw: "BG-VEJ B-J0021 S-721 L-LGE 20081211",
      },
    ],
  });
});

test("keeps subject and genre terms as separate filter values", () => {
  const row = parseDumpRecord(record([
    field("001", "000000000042"),
    field("008", "950117s1993    sp a          000 0 spa c"),
    field("100", "1 \x1faLópez Sáinz, Celia (\x1fd1927-)"),
    field("245", "10\x1faTítulo\x1fbsubítulo /"),
    field("600", "11\x1faLarramendi, Manuel \x1fd1690-1766-\x1fxBiblioteca"),
    field("650", " 1\x1faPolicía-\x1fzEuskadi"),
    field("655", " 4\x1faNovela"),
    field("852", "  \x1faBG-BIZ B-B0121 S-127 L-FHA 20060523"),
  ]));
  assert.equal(row.titn, "42");
  assert.equal(row.title, "Título");
  assert.equal(row.details.subtitle, "subítulo");
  assert.deepEqual(row.authors, ["López Sáinz, Celia (1927-)"]);
  assert.deepEqual(row.keywords, ["Larramendi, Manuel", "Biblioteca", "Policía", "Euskadi"]);
  assert.deepEqual(row.genres, ["Novela"]);
  assert.deepEqual(row.libraries, ["B0121"]);
});

test("a multi-volume integral becomes one record per volume ISBN", () => {
  const rows = parseDumpRecords(record([
    field("001", "000001358247"),
    field("245", "10\x1faThorgal /"),
    field("250", "  \x1fa1ª ed. integral"),
    field("300", "  \x1fa<9> v. :"),
    field("020", "  \x1fa978-84-679-3818-0 \x1fq(v.1)"),
    field("020", "  \x1fa978-84-679-4015-2 \x1fq(v.2)"),
    field("505", "00\x1fgVol. 1. \x1ftLa maga traicionada. -- \x1fgVol. 2. \x1ftMás allá de las sombras"),
    field("852", "  \x1faBG-ARA B-A0039 S-052 L-KOM 20210928"),
  ]));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].titn, "1358247-1");
  assert.equal(rows[0].title, "Thorgal. Vol. 1");
  assert.equal(rows[0].details.isbn, "978-84-679-3818-0");
  assert.equal(rows[0].details.volume, "1");
  assert.equal(rows[0].details.extent, "<9> v.");
  assert.equal(rows[0].details.contents, "La maga traicionada");
  assert.equal(rows[0].details.edition, "1ª ed. integral");
  assert.deepEqual(rows[0].libraries, ["A0039"]);
  assert.equal(rows[0].details.holdings[0].branch, "052");
  assert.equal(rows[1].titn, "1358247-2");
  assert.equal(rows[1].title, "Thorgal. Vol. 2");
  assert.equal(rows[1].details.isbn, "978-84-679-4015-2");
  assert.equal(rows[1].details.contents, "Más allá de las sombras");
  assert.equal(rows[1].details.holdings[0].branch, "052");
  assert.match(searchText(rows[0]), /La maga traicionada/);
  assert.match(searchText(rows[0]), /978-84-679-3818-0/);
});

test("ISBNs without a volume qualifier stay one record", () => {
  const rows = parseDumpRecords(record([
    field("001", "000000000099"),
    field("245", "10\x1faUn título /"),
    field("020", "  \x1fa978-84-000-0000-1 \x1fq(rústica)"),
    field("020", "  \x1fa978-84-000-0000-2 \x1fq(tapa dura)"),
    field("852", "  \x1faBG-ARA B-A0039 S-025 L-FHA 20200101"),
  ]));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].titn, "99");
  assert.equal(rows[0].details.isbn, "978-84-000-0000-1");
  assert.equal(rows[0].details.volume, undefined);
});

test("roman volume qualifiers split too", () => {
  const rows = parseDumpRecords(record([
    field("001", "000000000163"),
    field("245", "10\x1faComprender el Apocalipsis /"),
    field("020", "  \x1fa84-000-0001-1 \x1fq(t. I)"),
    field("020", "  \x1fa84-000-0001-2 \x1fq(t. II)"),
    field("852", "  \x1faBG-ARA B-A0039 S-025 L-FHA 20200101"),
  ]));
  assert.deepEqual(rows.map((row) => [row.titn, row.title]), [
    ["163-1", "Comprender el Apocalipsis. Vol. 1"],
    ["163-2", "Comprender el Apocalipsis. Vol. 2"],
  ]);
});

test("reads a plain dump and a gzip, and rejects a truncated file", async () => {
  const taken = takeRecords(Buffer.concat([fixture, fixture.subarray(0, 10)]));
  assert.equal(taken.records.length, 1);
  assert.equal(taken.rest.length, 10);

  const directory = mkdtempSync(join(tmpdir(), "catalogue-dump-"));
  const plain = join(directory, "two.mrc");
  const gzip = join(directory, "one.gz");
  const truncated = join(directory, "cut.mrc");
  writeFileSync(plain, Buffer.concat([fixture, fixture]));
  writeFileSync(gzip, gzipSync(fixture));
  writeFileSync(truncated, fixture.subarray(0, 40));

  const plainRows = [];
  for await (const row of readDump(plain)) plainRows.push(row.titn);
  assert.deepEqual(plainRows, ["4", "4"]);

  const gzipRows = [];
  for await (const row of readDump(gzip)) gzipRows.push(row.title);
  assert.deepEqual(gzipRows, ["El perrito que quería volar"]);

  await assert.rejects(() => collect(readDump(truncated)), /truncated ISO 2709 record/);
});

async function collect(records) {
  const rows = [];
  for await (const row of records) rows.push(row);
  return rows;
}

function field(tag, body) {
  return { tag, data: Buffer.from(body, "latin1") };
}

function record(fields) {
  let data = Buffer.alloc(0);
  const directory = [];
  for (const item of fields) {
    const content = Buffer.concat([item.data, Buffer.from([0x1e])]);
    directory.push(item.tag + String(content.length).padStart(4, "0") + String(data.length).padStart(5, "0"));
    data = Buffer.concat([data, content]);
  }
  const directoryBytes = Buffer.from(`${directory.join("")}\x1e`, "ascii");
  const base = 24 + directoryBytes.length;
  const payload = Buffer.concat([data, Buffer.from([0x1d])]);
  const leader = Buffer.from(
    `${String(base + payload.length).padStart(5, "0")}nam  22${String(base).padStart(5, "0")} c 4500`,
    "ascii",
  );
  return Buffer.concat([leader, directoryBytes, payload]);
}
