// MARC-8 ANSEL extended Latin, the encoding this Z39.50 server returns
// when leader byte 9 is blank. Diacritics precede the base character.
const COMBINING = {
  0xe0: "\u0309",
  0xe1: "\u0300",
  0xe2: "\u0301",
  0xe3: "\u0302",
  0xe4: "\u0303",
  0xe5: "\u0304",
  0xe6: "\u0306",
  0xe7: "\u0307",
  0xe8: "\u0308",
  0xe9: "\u030c",
  0xea: "\u030a",
  0xeb: "\ufe20",
  0xec: "\ufe21",
  0xed: "\u0315",
  0xee: "\u030b",
  0xef: "\u0310",
  0xf0: "\u0327",
  0xf1: "\u0328",
  0xf2: "\u0323",
  0xf3: "\u0324",
  0xf4: "\u0325",
  0xf5: "\u0333",
  0xf6: "\u0332",
  0xf7: "\u0326",
  0xf8: "\u031c",
  0xf9: "\u032e",
  0xfa: "\ufe22",
  0xfb: "\ufe23",
  0xfe: "\u0313",
};

const SPACING = {
  0xa1: "\u0141",
  0xa2: "\u00d8",
  0xa3: "\u0110",
  0xa4: "\u00de",
  0xa5: "\u00c6",
  0xa6: "\u0152",
  0xa7: "\u02b9",
  0xa8: "\u00b7",
  0xa9: "\u266d",
  0xaa: "\u00ae",
  0xab: "\u00b1",
  0xac: "\u01a0",
  0xad: "\u01af",
  0xae: "\u02bc",
  0xb0: "\u02bb",
  0xb1: "\u0142",
  0xb2: "\u00f8",
  0xb3: "\u0111",
  0xb4: "\u00fe",
  0xb5: "\u00e6",
  0xb6: "\u0153",
  0xb7: "\u02ba",
  0xb8: "\u0131",
  0xb9: "\u00a3",
  0xba: "\u00f0",
  0xbc: "\u01a1",
  0xbd: "\u01b0",
  0xc0: "\u00b0",
  0xc1: "\u2113",
  0xc2: "\u2117",
  0xc3: "\u00a9",
  0xc4: "\u266f",
  0xc5: "\u00bf",
  0xc6: "\u00a1",
};

const CIRCUMFLEX = "\u0302";

function isBase(byte) {
  if ((byte >= 0x41 && byte <= 0x5a) || (byte >= 0x61 && byte <= 0x7a)) return true;
  const spacing = SPACING[byte];
  return Boolean(spacing && /^\p{L}/u.test(spacing));
}

function graphic(byte) {
  if (SPACING[byte]) return SPACING[byte];
  if (byte < 0x20 || (byte >= 0x7f && byte < 0xa0)) return "";
  return String.fromCharCode(byte);
}

// AbsysNet writes the Spanish ordinal "ª", which MARC-8 has no code for,
// as a circumflex with no letter under it: "1ª ed". A circumflex before a
// letter is still a circumflex: être, château.
function orphaned(marks) {
  if (marks.length === 1 && marks[0] === CIRCUMFLEX) return "ª";
  return marks.join("");
}

function skipEscape(bytes, index) {
  let cursor = index + 1;
  if (bytes[cursor] === 0x4e || bytes[cursor] === 0x4f) return cursor + 1;
  while (cursor < bytes.length && bytes[cursor] >= 0x20 && bytes[cursor] <= 0x2f) cursor += 1;
  if (cursor < bytes.length && bytes[cursor] >= 0x30 && bytes[cursor] <= 0x7e) cursor += 1;
  return cursor;
}

export function marc8ToUnicode(value) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
  let text = "";
  const marks = [];
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index];
    if (byte === 0x1b) {
      index = skipEscape(bytes, index) - 1;
      continue;
    }
    const combining = COMBINING[byte];
    if (combining) {
      marks.push(combining);
      continue;
    }
    if (marks.length && isBase(byte)) {
      text += graphic(byte) + marks.reverse().join("");
      marks.length = 0;
      continue;
    }
    if (marks.length) {
      text += orphaned(marks);
      marks.length = 0;
    }
    text += graphic(byte);
  }
  if (marks.length) text += orphaned(marks);
  return text.normalize("NFC");
}
