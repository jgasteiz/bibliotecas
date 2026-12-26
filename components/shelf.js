"use client";

import { Cover } from "./cover";
import { BookActions } from "./book-actions";
import { useMarks } from "./marks";
import { coverSrc } from "../lib/books";
import { recordHref } from "../lib/routes";

const COPY = {
  wishlist: {
    title: "Lista de deseos",
    empty: "Todavía no hay libros para pedir prestado. Márcalos desde una búsqueda.",
    count: (n) => `${n} libro${n === 1 ? "" : "s"} para pedir prestado.`,
  },
  read: {
    title: "Leídos",
    empty: "Todavía no hay libros leídos o prestados. Márcalos cuando los hayas leído.",
    count: (n) => `${n} libro${n === 1 ? "" : "s"} leído${n === 1 ? "" : "s"} o prestado${n === 1 ? "" : "s"}.`,
  },
};

export function ShelfPage({ kind }) {
  const copy = COPY[kind];
  const { ready, signedIn, error, list } = useMarks();
  const books = list(kind);

  return (
    <section className="shelf">
      <h2>{copy.title}</h2>
      {!ready ? <p className="empty">Cargando la lista…</p> : null}
      {ready && !signedIn ? (
        <p className="empty">Entra para ver esta lista. <a href="/account">Entrar</a></p>
      ) : null}
      {ready && signedIn && error ? <p className="error" role="alert">{error}</p> : null}
      {ready && signedIn && !error && !books.length ? <p className="empty">{copy.empty}</p> : null}
      {ready && signedIn && books.length ? (
        <>
          <p className="count">{copy.count(books.length)}</p>
          <div className="results">
            {books.map((book) => {
              const when = book.createdAt
                ? new Date(book.createdAt).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" })
                : "";
              return (
                <article className="hit" key={book.titn}>
                  <a className="hit-main" href={recordHref(book.titn)}>
                    <Cover src={coverSrc(book.isbn)} title={book.title} />
                    <span>
                      <h2>{book.title}</h2>
                      <p className="meta">{[book.authors.join(", "), book.series, book.year, book.isbn, when && `Marcado el ${when}`].filter(Boolean).join(" · ")}</p>
                    </span>
                  </a>
                  <BookActions book={book} />
                </article>
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
}
