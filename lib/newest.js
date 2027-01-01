export const NEWEST_SORT = "novedades";

// Keep these patterns in step with catalogue_categories() in
// scripts/catalogue-model.sql and the newest migration. A genre can match
// more than one category.
export const CATEGORY_RULES = [
  { id: "novelas", label: "Novelas", pattern: "(novela|eleberri)" },
  { id: "comics", label: "Cómics", pattern: "(c[oó]mic|komiki|manga)" },
  { id: "cuentos", label: "Cuentos", pattern: "(cuento|ipuin)" },
  { id: "poesia", label: "Poesía", pattern: "poes[ií]a" },
  { id: "biografias", label: "Biografías", pattern: "biograf" },
  { id: "infantil", label: "Infantil", pattern: "(infantil|haur|álbumes ilustrados|album irudidun|libros infantiles)" },
  { id: "cine", label: "Cine", pattern: "(cine|zinema|películas cinematográficas)" },
  { id: "musica", label: "Música", pattern: "(música|musika|(^|[^[:alpha:]])(pop|popa|rock|rocka|jazz|blues|folk|soul|rap|metal)([^[:alpha:]]|$))" },
  { id: "teatro", label: "Teatro", pattern: "(teatro|antzerki)" },
  { id: "ensayo", label: "Ensayo", pattern: "(ensayo|saiakera)" },
];

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function categoryById(value) {
  const id = String(value ?? "").trim();
  if (!id) return null;
  return CATEGORY_RULES.find((category) => category.id === id) ?? null;
}

export function sortById(value) {
  return String(value ?? "").trim() === NEWEST_SORT ? NEWEST_SORT : "";
}

export function formatAddedOn(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match) return "";
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return "";
  return `${Number(match[3])} ${month} ${match[1]}`;
}

