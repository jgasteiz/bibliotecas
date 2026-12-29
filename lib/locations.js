const CATALOGUE_LIBRARY = {
  A0039: "Gasteiz-Udalaren Liburutegi Sarea",
  A0040: "Gasteiz-Arabako Foru Aldundia",
};

// Branch names are the ones the Z39.50 server returns. Labels are the
// Spanish names already used on the local record page.
const MUNICIPAL = [
  ["025", "El Pilar (adultos/as)", "Pilar (helduak)"],
  ["026", "Iparralde (adultos/as)", "Iparralde (helduak)"],
  ["027", "Judimendi (adultos/as)", "Judimendi (helduak)"],
  ["028", "Arriaga (adultos/as)", "Arriaga (helduak)"],
  ["029", "Ariznabarra", "Ariznabarra"],
  ["030", "Iparralde (infantil y juvenil)", "Iparralde (haur eta gazteak)"],
  ["031", "Aldabe (adultos/as)", "Aldabe (helduak)"],
  ["032", "Judimendi (infantil y juvenil)", "Judimendi (haur eta gazteak)"],
  ["033", "Arana", "Arana"],
  ["035", "Lakua (adultos/as)", "Lakua (helduak)"],
  ["036", "Lakua (infantil y juvenil)", "Lakua (haur eta gazteak)"],
  ["037", "El Pilar (infantil y juvenil)", "Pilar (haur eta gazteak)"],
  ["038", "Arriaga (infantil y juvenil)", "Arriaga (haur eta gazteak)"],
  ["039", "Aldabe (infantil y juvenil)", "Aldabe (haur eta gazteak)"],
  ["041", "Hegoalde (adultos/as)", "Hegoalde (helduak)"],
  ["042", "Abetxuko", "Abetxuku"],
  ["046", "Hegoalde (infantil y juvenil)", "Hegoalde (haur eta gazteak)"],
  ["050", "Ibaiondo (adultos/as)", "Ibaiondo (helduak)"],
  ["051", "Ibaiondo (infantil y juvenil)", "Ibaiondo (haur eta gazteak)"],
  ["052", "Salburua (adultos/as)", "Salburua (helduak)"],
  ["053", "Salburua (infantil y juvenil)", "Salburua (haur eta gazteak)"],
  ["058", "Zabalgana (adultos/as)", "Zabalgana (helduak)"],
  ["059", "Zabalgana (infantil y juvenil)", "Zabalgana (haur eta gazteak)"],
  ["034", "Depósito", "Biltegia"],
];

const DIPUTACION = [
  ["110", "Casa de Cultura Ignacio Aldecoa - Adultos", "Ignacio Aldecoa Kultura Etxea - Helduak"],
  ["111", "Casa de Cultura Ignacio Aldecoa - Infantil", "Ignacio Aldecoa Kultura Etxea - Haurrak"],
];

function location(library, [branch, label, catalogueBranch]) {
  return {
    id: `${library}/${branch}`,
    library,
    branch,
    label,
    catalogueLibrary: CATALOGUE_LIBRARY[library],
    catalogueBranch,
    group: library === "A0039" ? "municipal" : "diputacion",
  };
}

function byLabel(left, right) {
  return left.label.localeCompare(right.label, "es");
}

const municipal = MUNICIPAL.slice(0, -1).map((row) => location("A0039", row)).sort(byLabel);
const deposit = location("A0039", MUNICIPAL.at(-1));
const diputacion = DIPUTACION.map((row) => location("A0040", row)).sort(byLabel);

export const LOCATIONS = [...municipal, deposit, ...diputacion];

export const VITORIA = {
  id: "vitoria",
  label: "Vitoria-Gasteiz",
  ids: LOCATIONS.map((item) => item.id),
};

export const PLACES = [
  VITORIA,
  ...LOCATIONS.map((item) => ({ ...item, ids: [item.id] })),
];

const BY_ID = new Map(PLACES.map((place) => [place.id, place]));
const BY_HOLDING = new Map(LOCATIONS.flatMap((item) => [
  [`${item.library}/${item.branch}`, item],
  [`${item.catalogueLibrary}/${item.catalogueBranch}`, item],
]));

export function placeById(id) {
  return BY_ID.get(String(id ?? "")) ?? VITORIA;
}

export function placeIds(place) {
  return place?.ids ?? VITORIA.ids;
}

export function locationOf(holding) {
  const library = holding?.library ?? "";
  const branch = holding?.branch ?? "";
  return BY_HOLDING.get(`${library}/${branch}`) ?? null;
}

export function holdingMatches(holding, place) {
  const location = locationOf(holding);
  if (!location) return false;
  return placeIds(place).includes(location.id);
}

export function keepLocalRecord(row) {
  const holdings = (row?.details?.holdings ?? []).filter((holding) => locationOf(holding));
  if (!holdings.length) return null;
  return {
    ...row,
    libraries: [...new Set(holdings.map((holding) => holding.library))],
    locations: [...new Set(holdings.map((holding) => holding.branch))],
    details: { ...row.details, holdings },
  };
}
