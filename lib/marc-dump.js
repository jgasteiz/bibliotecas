import { createReadStream } from "node:fs";
import { createGunzip } from "node:zlib";

const AUTHOR_TAGS = ["100", "110", "111", "700", "710", "711"];
const KEYWORD_TAGS = ["600", "610", "611", "630", "650", "651", "653"];
const NAME_CODES = new Set(["a", "b", "c", "d", "n", "q"]);
const SUBJECT_CODES = new Set(["a", "b", "v", "x", "y", "z"]);
const GENRE_CODES = new Set(["a", "v", "x"]);
const MIN_RECORD_LENGTH = 25;
const MAX_RECORD_LENGTH = 99999;

// Absys leaves leader byte 9 blank, which means MARC-8, but this dump's
// bytes are ISO-8859-1: ó is 0xF3, not an acute followed by o. Decoding
// those bytes as MARC-8 turns "López" into "Lp̤ez". A leader "a" is UTF-8,
// the same rule the live Z39.50 parser uses.
function decode(record, value) {
  if (record[9] === 0x61) return value.toString("utf8");
  return value.toString("latin1");
}

function clean(text) {
  return text.replace(/\s+/g, " ").trim().replace(/[/,;:.]+$/, "").trim();
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function isoDate(value) {
  if (!/^\d{8}$/.test(value)) return "";
  const year = value.slice(0, 4);
  const month = value.slice(4, 6);
  const day = value.slice(6, 8);
  if (month < "01" || month > "12" || day < "01" || day > "31") return "";
  return `${year}-${month}-${day}`;
}

export function parseHolding(value) {
  const raw = clean(value);
  if (!raw) return null;
  const tokens = {};
  for (const part of raw.split(" ")) {
    const dash = part.indexOf("-");
    if (dash <= 0) continue;
    const prefix = part.slice(0, dash);
    if (!/^[A-Z]+$/.test(prefix)) continue;
    tokens[prefix] = part.slice(dash + 1);
  }
  const date = raw.match(/(?:^|\s)(\d{8})$/)?.[1] ?? "";
  return {
    library: tokens.B ?? "",
    branch: tokens.S ?? "",
    section: tokens.L ?? "",
    territory: tokens.BG ?? "",
    addedOn: isoDate(date),
    raw,
  };
}

function fieldsOf(record) {
  const base = Number(record.subarray(12, 17).toString("ascii"));
  if (!Number.isInteger(base) || base < 25 || base > record.length) {
    throw new Error("invalid ISO 2709 base address");
  }
  const fields = [];
  for (let offset = 24; offset + 12 <= base && record[offset] !== 0x1e; offset += 12) {
    const tag = record.subarray(offset, offset + 3).toString("ascii");
    const length = Number(record.subarray(offset + 3, offset + 7).toString("ascii"));
    const start = Number(record.subarray(offset + 7, offset + 12).toString("ascii"));
    const end = base + start + length - 1;
    if (!/^\d{3}$/.test(tag) || !Number.isInteger(length) || length < 1 || start < 0 || end > record.length) {
      throw new Error(`invalid ISO 2709 field ${tag}`);
    }
    fields.push({ tag, data: record.subarray(base + start, end) });
  }
  return fields;
}

function codedParts(record, data) {
  const text = decode(record, data.subarray(2));
  const parts = [];
  for (const part of text.split("\x1f").slice(1)) {
    const code = part[0];
    const value = clean(part.slice(1));
    if (!code || !value) continue;
    parts.push({ code, value });
  }
  return parts;
}

function subfields(record, data) {
  const fields = {};
  for (const part of codedParts(record, data)) {
    fields[part.code] = fields[part.code] ? `${fields[part.code]} ${part.value}` : part.value;
  }
  return fields;
}

function control(record, fields, tag) {
  const field = fields.find((item) => item.tag === tag);
  return field ? decode(record, field.data) : "";
}

function dataFields(record, fields, tag) {
  return fields.filter((field) => field.tag === tag).map((field) => subfields(record, field.data));
}

function name(record, data) {
  const parts = codedParts(record, data).filter((part) => NAME_CODES.has(part.code));
  if (!parts.some((part) => part.code === "a")) return "";
  return clean(parts.map((part) => part.value).join(""));
}

function terms(record, data, codes) {
  return codedParts(record, data)
    .filter((part) => codes.has(part.code))
    .map((part) => clean(part.value.replace(/-+$/, "")));
}

function seriesStatement(record, data) {
  const statements = [];
  let current = null;
  for (const part of codedParts(record, data)) {
    if (part.code === "a") {
      if (current) statements.push(current);
      current = { title: part.value, volume: "" };
    } else if (part.code === "v" && current) {
      current.volume = current.volume ? `${current.volume}, ${part.value}` : part.value;
    }
  }
  if (current) statements.push(current);
  return statements.map((item) => (item.volume ? `${item.title}, ${item.volume}` : item.title));
}

function isbnOf(field) {
  const value = clean((field?.a || field?.z || "").replace(/\s*\([^)]*\)\s*$/, ""));
  return value;
}

const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

function romanToInt(value) {
  const text = value.toUpperCase();
  let total = 0;
  for (let index = 0; index < text.length; index += 1) {
    const current = ROMAN[text[index]];
    const next = ROMAN[text[index + 1]] ?? 0;
    if (!current) return 0;
    total += current < next ? -current : current;
  }
  return total > 0 && total < 1000 ? total : 0;
}

// 020 $q names the volume of that ISBN: (v.1), (t. II).
export function volumeNumber(value) {
  const match = String(value ?? "").match(/\b(?:vol|tomo|t|v)\.?\s*(\d{1,3}|[ivxlcdm]{1,8})\b/i);
  if (!match) return "";
  const token = match[1];
  if (/^\d+$/.test(token)) return String(Number(token));
  const roman = romanToInt(token);
  return roman ? String(roman) : "";
}

function volumeIsbns(record, fields) {
  const seen = new Set();
  const volumes = [];
  for (const field of dataFields(record, fields, "020")) {
    const isbn = isbnOf(field);
    const number = volumeNumber(field.q ?? "");
    if (!isbn || !number || seen.has(number)) continue;
    seen.add(number);
    volumes.push({ number, isbn });
  }
  volumes.sort((left, right) => Number(left.number) - Number(right.number));
  return volumes.length >= 2 ? volumes : [];
}

function contentsByVolume(record, fields) {
  const found = new Map();
  for (const field of fields.filter((item) => item.tag === "505")) {
    let number = "";
    let titles = [];
    const store = () => {
      const text = clean(titles.join(" ").replace(/\s+--$/, ""));
      if (number && text && !found.has(number)) found.set(number, text);
      titles = [];
    };
    for (const part of codedParts(record, field.data)) {
      if (part.code === "g") {
        store();
        number = volumeNumber(part.value);
      } else if (part.code === "t" && number) {
        titles.push(part.value.replace(/\s*--\s*$/, ""));
      }
    }
    store();
  }
  return found;
}

function volumeTitle(title, number) {
  const base = title.replace(/[.\s]+$/, "");
  return `${base}. Vol. ${number}`;
}

function yearOf(publication, fixed) {
  const stated = clean(publication.c ?? "");
  if (stated) return stated;
  const date = fixed.slice(7, 11);
  return /^\d{4}$/.test(date) ? date : "";
}

function languageOf(fixed) {
  if (fixed.length < 38) return "";
  return fixed.slice(35, 38).trim();
}

export function searchText(row) {
  const details = row.details ?? {};
  return [
    row.title,
    ...(row.authors ?? []),
    ...(row.keywords ?? []),
    ...(row.genres ?? []),
    details.series,
    details.isbn,
    details.subtitle,
    details.publisher,
    details.contents,
  ].filter(Boolean).join(" ");
}

export function parseDumpRecord(record) {
  if (!Buffer.isBuffer(record) || record.length < MIN_RECORD_LENGTH || record[record.length - 1] !== 0x1d) {
    throw new Error("invalid ISO 2709 record");
  }
  const fields = fieldsOf(record);
  const titn = control(record, fields, "001").trim().replace(/^0+(?=\d)/, "");
  if (!/^[0-9]{1,12}$/.test(titn)) {
    throw new Error(`record identifier is not a titn: ${JSON.stringify(control(record, fields, "001").trim())}`);
  }
  const titleField = dataFields(record, fields, "245")[0] ?? {};
  const publication = dataFields(record, fields, "264")[0] ?? dataFields(record, fields, "260")[0] ?? {};
  const fixed = control(record, fields, "008");
  const holdings = fields
    .filter((field) => field.tag === "852")
    .map((field) => parseHolding(codedParts(record, field.data).map((part) => part.value).join(" ")))
    .filter(Boolean);
  const details = { holdings };
  const isbn = dataFields(record, fields, "020").map(isbnOf).find(Boolean) ?? "";
  const year = yearOf(publication, fixed);
  const language = languageOf(fixed);
  const publisher = [publication.a, publication.b].filter(Boolean).join(" : ");
  const edition = dataFields(record, fields, "250")[0]?.a ?? "";
  const series = fields
    .filter((field) => field.tag === "490")
    .flatMap((field) => seriesStatement(record, field.data))
    .join("; ");
  const subtitle = titleField.b ?? "";
  const timestamp = control(record, fields, "005").trim();
  if (isbn) details.isbn = isbn;
  if (year) details.year = year;
  if (language) details.language = language;
  if (publisher) details.publisher = publisher;
  if (edition) details.edition = edition;
  if (series) details.series = series;
  if (subtitle) details.subtitle = subtitle;
  if (timestamp) details.timestamp = timestamp;
  return {
    titn,
    title: titleField.a ?? "",
    authors: unique(fields.filter((field) => AUTHOR_TAGS.includes(field.tag)).map((field) => name(record, field.data))),
    keywords: unique(fields.filter((field) => KEYWORD_TAGS.includes(field.tag)).flatMap((field) => terms(record, field.data, SUBJECT_CODES))),
    genres: unique(fields.filter((field) => field.tag === "655").flatMap((field) => terms(record, field.data, GENRE_CODES))),
    libraries: unique(holdings.map((holding) => holding.library)),
    locations: unique(holdings.map((holding) => holding.branch)),
    details,
  };
}

// The dump's 852 is one line per branch, not one line per copy. An integral
// still names each volume in 020 $q, so those volumes become separate records.
export function parseDumpRecords(record) {
  const row = parseDumpRecord(record);
  const fields = fieldsOf(record);
  const volumes = volumeIsbns(record, fields);
  if (!volumes.length) return [row];
  const contents = contentsByVolume(record, fields);
  const extent = dataFields(record, fields, "300")[0]?.a ?? "";
  return volumes.map((volume) => {
    const details = { ...row.details, isbn: volume.isbn, volume: volume.number };
    if (extent) details.extent = extent;
    const text = contents.get(volume.number);
    if (text) details.contents = text;
    return {
      ...row,
      titn: `${row.titn}-${volume.number}`,
      title: volumeTitle(row.title, volume.number),
      details,
    };
  });
}

export function takeRecords(buffer) {
  const records = [];
  let offset = 0;
  while (buffer.length - offset >= 5) {
    const lengthText = buffer.subarray(offset, offset + 5).toString("ascii");
    const length = Number(lengthText);
    if (!/^\d{5}$/.test(lengthText) || length < MIN_RECORD_LENGTH || length > MAX_RECORD_LENGTH) {
      throw new Error("invalid ISO 2709 record length");
    }
    if (buffer.length - offset < length) break;
    if (buffer[offset + length - 1] !== 0x1d) throw new Error("ISO 2709 record is missing its terminator");
    records.push(buffer.subarray(offset, offset + length));
    offset += length;
  }
  return { records, rest: buffer.subarray(offset) };
}

export async function* readDump(filePath) {
  const file = createReadStream(filePath);
  const source = filePath.toLowerCase().endsWith(".gz") ? file.pipe(createGunzip()) : file;
  let pending = Buffer.alloc(0);
  try {
    for await (const chunk of source) {
      const buffer = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      const taken = takeRecords(buffer);
      pending = Buffer.from(taken.rest);
      for (const record of taken.records) {
        for (const row of parseDumpRecords(record)) yield row;
      }
    }
    if (pending.length) throw new Error(`truncated ISO 2709 record (${pending.length} bytes left)`);
  } finally {
    source.destroy();
    file.destroy();
  }
}
