export function bookSnapshot(book) {
  const authors = Array.isArray(book.authors)
    ? book.authors.filter(Boolean).slice(0, 12)
    : String(book.authors || "").split(", ").filter(Boolean).slice(0, 12);
  return {
    titn: String(book.titn ?? ""),
    title: String(book.title || "Sin título").slice(0, 500),
    authors,
    series: String(book.series || "").slice(0, 300),
    year: String(book.year || "").slice(0, 32),
    isbn: String(book.isbn || "").slice(0, 32),
  };
}

export function coverSrc(isbn) {
  const id = String(isbn ?? "").replace(/-/g, "");
  if (!/^(?:\d{9}[\dXx]|\d{13})$/.test(id)) return "";
  return `/api/covers/${id}`;
}

export function authorsOf(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  return [];
}
