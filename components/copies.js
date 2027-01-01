import { BookActions } from "./book-actions";
import { Cover } from "./cover";
import { coverPath } from "../lib/catalogue.js";
import { categoryById, formatAddedOn } from "../lib/newest.js";
import { recordHref, searchHref } from "../lib/routes";

function splitCopies(record, network) {
  const preferred = new Set(network?.ids ?? []);
  const lead = [];
  const rest = [];
  for (const library of record.copies) {
    const here = [];
    const elsewhere = [];
    for (const branch of library.branches) {
      const selected = !preferred.size || preferred.has(`${library.code}/${branch.code}`);
      (selected ? here : elsewhere).push(branch);
    }
    if (here.length) lead.push({ ...library, branches: here });
    if (elsewhere.length) rest.push({ ...library, branches: elsewhere });
  }
  return { lead, rest, misses: preferred.size > 0 && !lead.length && record.copies.length > 0 };
}

export function RecordView({ record, network, backHref, apiMode = false }) {
  const { lead, rest, misses } = splitCopies(record, network);
  const shown = lead.length ? lead : rest;
  const extra = lead.length ? rest : [];

  return (
    <>
      {backHref ? <a className="back" href={backHref}>Volver a resultados</a> : null}
      <article className="record">
        <Cover src={coverPath(record.cover)} title={record.title} />
        <div>
          <div className="record-head">
            <h2>{record.title}</h2>
            <BookActions book={record} labeled />
          </div>
          <p className="meta">{[record.authors.join(", "), record.series, record.publisher, record.year, record.edition, record.isbn].filter(Boolean).join(" · ")}</p>
          <p className="meta"><a className="permalink" href={record.permalink} target="_blank" rel="noreferrer">Ficha en el catálogo</a></p>
        </div>
      </article>
      <p className="source">{apiMode
        ? "El catálogo en línea indica la sucursal y la signatura. Es más lento, pero más preciso y fiable. No indica si el ejemplar está prestado."
        : "El catálogo local indica la sucursal y la sección. No incluye la signatura ni si el ejemplar está prestado."}</p>
      {misses ? (
        <p className="empty">Ningún ejemplar en {network.label}.</p>
      ) : null}
      {shown.length ? shown.map((library) => <LibraryCard key={library.code || library.name} library={library} />) : (
        <p className="empty">Este registro no tiene ejemplares localizados.</p>
      )}
      {extra.length ? (
        <details className="more">
          <summary>Ver {extra.length} centro{extra.length === 1 ? "" : "s"} más</summary>
          {extra.map((library) => <LibraryCard key={`${library.code || library.name}-rest`} library={library} />)}
        </details>
      ) : null}
    </>
  );
}

export function ResultList({ page }) {
  if (!page.results.length) {
    return (
      <>
        <p className="empty">No hay más resultados{page.query ? ` para “${page.query}”` : ""}.</p>
        <Pager page={page} />
      </>
    );
  }
  const note = page.searchedAs && page.searchedAs !== page.query
    ? ` ISBN consultado como ${page.searchedAs}.`
    : "";
  const limited = page.scanNote ? ` ${page.scanNote}` : "";
  const shown = page.from && page.total && !page.scanNote && page.shown < page.total
    ? `Mostrando ${page.from}–${page.to} de ${page.total}`
    : `${page.shown} resultado${page.shown === 1 ? "" : "s"}`;
  const scope = [categoryById(page.category)?.label, page.network.label].filter(Boolean).join(" en ");
  const order = page.sort === "novedades" ? " Orden: novedades primero." : "";

  return (
    <>
      <p className="count">{shown} en {scope}.{note}{limited}{order}</p>
      <div className="results">
        {page.results.map((hit) => (
          <Hit key={hit.titn} hit={hit} query={page.query} network={page.network.id} page={page.page} filters={page} />
        ))}
      </div>
      <Pager page={page} />
    </>
  );
}

function Pager({ page }) {
  if (!page.hasPrev && !page.hasNext) return null;
  const pages = !page.scanNote && page.pageSize && page.total > page.pageSize
    ? Math.ceil(page.total / page.pageSize)
    : 0;
  const label = pages > 1 ? `Página ${page.page} de ${pages}` : `Página ${page.page}`;
  return (
    <nav className="pager" aria-label="Páginas de resultados">
      {page.hasPrev ? (
        <a rel="prev" href={searchHref(page.query, page.network.id, page.page - 1, page)}>Anterior</a>
      ) : <span />}
      <span>{label}</span>
      {page.hasNext ? (
        <a rel="next" href={searchHref(page.query, page.network.id, page.page + 1, page)}>Siguiente</a>
      ) : <span />}
    </nav>
  );
}

function Hit({ hit, query, network, page, filters }) {
  const byline = hit.authors.length
    ? hit.authors.slice(0, 3).join(", ") + (hit.authors.length > 3 ? ` y ${hit.authors.length - 3} más` : "")
    : hit.subtitle;
  return (
    <article className="hit">
      <a className="hit-main" href={recordHref(hit.titn, query, network, page, filters)}>
        <Cover src={coverPath(hit.cover)} title={hit.title} />
        <span>
          <h2>{hit.title}</h2>
          <p className="meta">{[byline, hit.series, hit.year, hit.isbn].filter(Boolean).join(" · ")}</p>
        </span>
        <span className="badge">{formatAddedOn(hit.addedOn) || "Ver copias"}</span>
      </a>
      <BookActions book={hit} />
    </article>
  );
}

function LibraryCard({ library }) {
  const counts = countCopies(library);
  return (
    <section className="library">
      <header>
        <h3>{library.name}</h3>
        <p className="meta">{summary(counts)}</p>
      </header>
      {library.branches.map((branch) => (
        <div className="branch" key={branch.code || branch.name}>
          <h4>{branch.name}</h4>
          <table>
            <thead>
              <tr>
                <th>Localización</th>
                <th>Signatura</th>
                <th>Código</th>
              </tr>
            </thead>
            <tbody>
              {branch.copies.map((copy) => (
                <tr key={copy.barcode || `${copy.callNumber}-${copy.status}`}>
                  <td data-label="Localización">{copy.location || "—"}</td>
                  <td data-label="Signatura">{copy.callNumber || "—"}</td>
                  <td data-label="Código">{copy.barcode || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}

function countCopies(library) {
  return library.branches.reduce((total, branch) => total + branch.copies.length, 0);
}

function summary(counts) {
  return `${counts} ejemplar${counts === 1 ? "" : "es"} localizado${counts === 1 ? "" : "s"}`;
}
