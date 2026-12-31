import { connect } from "node:net";
import { marc8ToUnicode } from "./marc8.js";
import { volumeNumber } from "./volumes.js";

const HOST = "z39-katalogoak.euskadi.eus";
const PORT = 2210;
const DATABASE = "ABNET_DB_CATA";
const TIMEOUT_MS = 20_000;
const INIT = Buffer.from(
  "b464830200e0840300e9a2850404000000860404000000a7101a0e7a333935302f61627379734e45549f6e0238319f6f0359415a9f702f352e33392e302065616533336336383834336437333337633139353838383230306137326338663361663365623261",
  "hex",
);

function lengthBytes(length) {
  if (length < 128) return Buffer.from([length]);
  const bytes = [];
  let value = length;
  while (value > 0) {
    bytes.unshift(value & 0xff);
    value >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function tlv(tag, content) {
  return Buffer.concat([Buffer.from(tag), lengthBytes(content.length), content]);
}

function integerBytes(value) {
  if (value < 128) return Buffer.from([value]);
  const hex = value.toString(16).padStart(2, "0");
  const bytes = Buffer.from(hex.length % 2 ? `0${hex}` : hex, "hex");
  return bytes[0] & 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes;
}

export function searchRequest(use, term) {
  const encoded = Buffer.from(term, "latin1");
  const value = integerBytes(use);
  const attributes = Buffer.concat([
    Buffer.from([0x9f, 0x78, 0x01, 0x01]),
    Buffer.from([0x9f, 0x79, value.length]),
    value,
  ]);
  const attributeList = tlv([0xbf, 0x2c], tlv([0x30], attributes));
  const termField = Buffer.concat([Buffer.from([0x9f, 0x2d, encoded.length]), encoded]);
  const query = tlv([0xb5], tlv([0xa1], Buffer.concat([
    Buffer.from([0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x13, 0x03, 0x01]),
    tlv([0xa0], tlv([0xbf, 0x66], Buffer.concat([attributeList, termField]))),
  ])));
  const database = Buffer.concat([
    Buffer.from([0x9f, 0x69, DATABASE.length]),
    Buffer.from(DATABASE),
  ]);
  return tlv([0xb6], Buffer.concat([
    Buffer.from([0x8d, 0x01, 0x00, 0x8e, 0x01, 0x01, 0x8f, 0x01, 0x00, 0x90, 0x01, 0x01, 0x91, 0x01, 0x31]),
    tlv([0xb2], database),
    query,
  ]));
}

export function presentRequest(start, count) {
  const startBytes = integerBytes(start);
  const countBytes = integerBytes(count);
  return tlv([0xb8], Buffer.concat([
    Buffer.from([0x9f, 0x1f, 0x01, 0x31]),
    Buffer.from([0x9e, startBytes.length]),
    startBytes,
    Buffer.from([0x9d, countBytes.length]),
    countBytes,
    Buffer.from([0x9f, 0x68, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x13, 0x05, 0x0a]),
  ]));
}

function reader(socket) {
  let buffer = Buffer.alloc(0);
  let pending = null;
  const fail = (error) => pending?.reject(error);
  socket.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    pending?.resolve();
  });
  socket.on("error", fail);
  socket.on("timeout", () => fail(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
  socket.on("end", () => fail(Object.assign(new Error("closed"), { code: "ECONNRESET" })));

  async function read(length) {
    while (buffer.length < length) {
      await new Promise((resolve, reject) => {
        pending = { resolve, reject };
      });
      pending = null;
    }
    const out = buffer.subarray(0, length);
    buffer = buffer.subarray(length);
    return out;
  }

  async function ensure(length) {
    while (buffer.length < length) {
      await new Promise((resolve, reject) => {
        pending = { resolve, reject };
      });
      pending = null;
    }
  }

  async function element() {
    const parts = [];
    const take = async (length) => {
      const bytes = await read(length);
      parts.push(bytes);
      return bytes;
    };
    const tag = await take(1);
    if ((tag[0] & 0x1f) === 0x1f) {
      let next;
      do next = await take(1);
      while (next[0] & 0x80);
    }
    const lengthByte = (await take(1))[0];
    if (lengthByte === 0x80) {
      while (true) {
        await ensure(2);
        if (buffer[0] === 0 && buffer[1] === 0) {
          await take(2);
          break;
        }
        parts.push(await element());
      }
    } else {
      let length = lengthByte;
      if (lengthByte >= 128) {
        const bytes = await take(lengthByte & 0x7f);
        length = bytes.reduce((total, byte) => (total << 8) + byte, 0);
      }
      if (length) parts.push(await read(length));
    }
    return Buffer.concat(parts);
  }

  return { pdu: element };
}

function readInteger(content, tag) {
  let offset = 0;
  while (offset < content.length) {
    if (content[offset] !== tag) {
      offset += 1;
      continue;
    }
    const length = content[offset + 1];
    if (length === undefined || length >= 128 || offset + 2 + length > content.length) {
      offset += 1;
      continue;
    }
    let value = 0;
    for (let index = 0; index < length; index += 1) value = (value << 8) + content[offset + 2 + index];
    return value;
  }
  return null;
}

function marcRecords(buffer) {
  const records = [];
  for (let index = 0; index + 24 < buffer.length; index += 1) {
    if (buffer[index] < 0x30 || buffer[index] > 0x39) continue;
    const length = Number(buffer.subarray(index, index + 5).toString("ascii"));
    if (!Number.isInteger(length) || length < 50 || index + length > buffer.length) continue;
    if (buffer[index + length - 1] !== 0x1d) continue;
    records.push(buffer.subarray(index, index + length));
    index += length - 1;
  }
  return records;
}

function clean(text) {
  return text.replace(/\s+/g, " ").trim().replace(/[/,;:.]+$/, "").trim();
}

function codedParts(data, decode) {
  const text = data.subarray(2).toString("latin1");
  const parts = [];
  for (const part of text.split("\x1f").slice(1)) {
    const code = part[0];
    const value = decode(Buffer.from(part.slice(1), "latin1"));
    if (!code || !value) continue;
    parts.push({ code, value });
  }
  return parts;
}

function subfields(data, decode) {
  const fields = {};
  for (const part of codedParts(data, decode)) {
    fields[part.code] = fields[part.code] ? `${fields[part.code]} ${part.value}` : part.value;
  }
  return fields;
}

function seriesStatement(data, decode) {
  const statements = [];
  let current = null;
  for (const part of codedParts(data, decode)) {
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

export function parseMarc(record) {
  const unicode = record[9] === 0x61;
  const decode = (value) => clean(unicode ? value.toString("utf8") : marc8ToUnicode(value));
  const base = Number(record.subarray(12, 17).toString("ascii"));
  const fields = [];
  for (let offset = 24; record[offset] !== 0x1e && offset + 12 <= record.length; offset += 12) {
    const tag = record.subarray(offset, offset + 3).toString("ascii");
    const length = Number(record.subarray(offset + 3, offset + 7).toString("ascii"));
    const start = Number(record.subarray(offset + 7, offset + 12).toString("ascii"));
    fields.push({ tag, data: record.subarray(base + start, base + start + length - 1) });
  }
  const control = (tag) => decode(fields.find((field) => field.tag === tag)?.data ?? Buffer.alloc(0));
  const dataFields = (tag) => fields.filter((field) => field.tag === tag).map((field) => subfields(field.data, decode));
  const person = (field) => {
    if (!field?.a) return "";
    return field.d ? `${field.a}${field.d}` : field.a;
  };
  const authors = [person(dataFields("100")[0]), ...dataFields("700").map(person)].filter(Boolean);
  const publication = dataFields("260")[0] ?? {};
  const isbns = dataFields("020").map((field) => ({
    isbn: clean((field.a || field.z || "").replace(/\s*\([^)]*\)\s*$/, "")),
    qualifier: field.q ?? "",
    volume: volumeNumber(field.q ?? ""),
  })).filter((field) => field.isbn);
  const isbn = isbns[0] ?? {};
  const holdings = dataFields("852").map((field) => ({
    library: field.a ?? "",
    branch: field.b ?? "",
    location: field.c ?? "",
    callNumber: field.j ?? "",
    extension: field.m ?? "",
    barcode: field.p ?? "",
  })).filter((holding) => holding.library || holding.branch);
  const series = fields
    .filter((field) => field.tag === "490")
    .flatMap((field) => seriesStatement(field.data, decode))
    .join("; ");
  return {
    titn: control("001").replace(/^0+/, ""),
    title: dataFields("245")[0]?.a ?? "",
    series,
    authors,
    isbn: isbn.isbn || "",
    isbns,
    year: publication.c || record.subarray(7, 11).toString("ascii"),
    publisher: [publication.a, publication.b].filter(Boolean).join(" : "),
    edition: dataFields("250")[0]?.a ?? "",
    holdings,
  };
}

export class Z3950Client {
  async open() {
    this.socket = connect({ host: HOST, port: PORT, family: 4 });
    this.socket.setTimeout(TIMEOUT_MS);
    await new Promise((resolve, reject) => {
      const fail = (error) => reject(Object.assign(error, { code: error.code || "ECONNRESET" }));
      this.socket.once("connect", resolve);
      this.socket.once("error", fail);
      this.socket.once("timeout", () => fail(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
    });
    this.reader = reader(this.socket);
    this.socket.write(INIT);
    const response = await this.reader.pdu();
    if (!response.includes(Buffer.from("RLPE"))) {
      throw Object.assign(new Error("rejected"), { code: "ECONNRESET" });
    }
  }

  async search(use, term) {
    this.socket.write(searchRequest(use, term));
    const response = await this.reader.pdu();
    const count = readInteger(response, 0x97);
    if (count === null) throw Object.assign(new Error("search"), { code: "ECONNRESET" });
    return count;
  }

  async present(start, count) {
    this.socket.write(presentRequest(start, count));
    const response = await this.reader.pdu();
    return marcRecords(response).map(parseMarc).filter((record) => record.titn && record.title);
  }

  close() {
    this.socket?.destroy();
  }
}
