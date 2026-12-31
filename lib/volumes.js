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

export function volumeTitle(title, number) {
  const base = String(title ?? "").replace(/[.\s]+$/, "");
  return `${base}. Vol. ${number}`;
}

function trailingNumber(value) {
  const match = String(value ?? "").match(/(?:^|[^0-9])(\d{1,3})$/);
  if (!match) return "";
  const number = String(Number(match[1]));
  return number === "0" ? "" : number;
}

function holdingVolume(holding) {
  return volumeNumber(holding?.extension)
    || volumeNumber(holding?.callNumber)
    || trailingNumber(holding?.extension)
    || trailingNumber(holding?.callNumber);
}

function holdingsFor(holdings, number, known) {
  const assigned = [];
  const shared = [];
  for (const holding of holdings ?? []) {
    const volume = holdingVolume(holding);
    if (volume && known.has(volume)) {
      if (volume === number) assigned.push(holding);
    } else {
      shared.push(holding);
    }
  }
  return [...assigned, ...shared];
}

// A live catalogue hit is one bibliographic record even when each volume has
// its own ISBN. Those volumes are separate results. A copy whose signatura or
// extensión names a volume stays on that volume; the others are the set.
export function expandVolumeRecords(record) {
  const seen = new Set();
  const volumes = [];
  for (const field of record?.isbns ?? []) {
    const isbn = field.isbn || "";
    const number = volumeNumber(field.qualifier || "") || (/^\d+$/.test(String(field.volume ?? "")) ? String(Number(field.volume)) : "");
    if (!isbn || !number || seen.has(number)) continue;
    seen.add(number);
    volumes.push({ number, isbn });
  }
  volumes.sort((left, right) => Number(left.number) - Number(right.number));
  if (volumes.length < 2) return [record];
  const known = new Set(volumes.map((volume) => volume.number));
  return volumes.map((volume) => ({
    ...record,
    titn: `${record.titn}-${volume.number}`,
    title: volumeTitle(record.title, volume.number),
    isbn: volume.isbn,
    volume: volume.number,
    holdings: holdingsFor(record.holdings, volume.number, known),
  }));
}

export function orderByIsbn(records, query) {
  const compact = String(query ?? "").replace(/[-\s]/g, "");
  if (!compact) return records;
  return records
    .map((record, index) => ({
      record,
      index,
      rank: String(record.isbn ?? "").replace(/[-\s]/g, "") === compact ? 0 : 1,
    }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map((item) => item.record);
}
