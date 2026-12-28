import { BookActions } from "./book-actions";
import { Cover } from "./cover";
import { coverPath } from "../lib/catalogue.js";
import { recordHref, searchHref } from "../lib/routes";

export function RecordView({ record, network, backHref }) {
  const preferred = network?.libraries ?? [];
  const libraries = [...record.copies].sort(
    (a, b) => rankLibrary(b.name, preferred) - rankLibrary(a.name, preferred),
  );
  const local = libraries.filter((library) => rankLibrary(library.name, preferred) > 0);
  const lead = local.length ? local : libraries;
  const rest = local.length ? libraries.filter((library) => !local.includes(library)) : [];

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
      <p className="source">{record.copies.some((library) => library.branches.some((branch) => branch.copies.some((copy) => copy.callNumber)))
        ? "El catálogo indica la sucursal y la signatura. No indica si el ejemplar está prestado."
        : "El catálogo local indica la sucursal y la sección. No incluye la signatura ni si el ejemplar está prestado."}</p>
      {preferred.length && libraries.length && !libraries.some((library) => preferred.includes(library.name)) ? (
        <p className="empty">Ningún ejemplar en {network.label}.</p>
      ) : null}
      {lead.length ? lead.map((library) => <LibraryCard key={library.code || library.name} library={library} />) : (
        <p className="empty">Este registro no tiene ejemplares localizados.</p>
      )}
      {rest.length ? (
        <details className="more">
          <summary>Ver {rest.length} centro{rest.length === 1 ? "" : "s"} más</summary>
          {rest.map((library) => <LibraryCard key={library.code || library.name} library={library} />)}
        </details>
      ) : null}
    </>
  );
}

export function ResultList({ page }) {
  if (!page.results.length) {
    return (
      <>
        <p className="empty">No hay más resultados para “{page.query}”.</p>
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

  return (
    <>
      <p className="count">{shown} en {page.network.label}.{note}{limited}</p>
      <div className="results">
        {page.results.map((hit) => (
          <Hit key={hit.titn} hit={hit} query={page.query} network={page.network.id} page={page.page} />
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
        <a rel="prev" href={searchHref(page.query, page.network.id, page.page - 1)}>Anterior</a>
      ) : <span />}
      <span>{label}</span>
      {page.hasNext ? (
        <a rel="next" href={searchHref(page.query, page.network.id, page.page + 1)}>Siguiente</a>
      ) : <span />}
    </nav>
  );
}

function Hit({ hit, query, network, page }) {
  const byline = hit.authors.length
    ? hit.authors.slice(0, 3).join(", ") + (hit.authors.length > 3 ? ` y ${hit.authors.length - 3} más` : "")
    : hit.subtitle;
  return (
    <article className="hit">
      <a className="hit-main" href={recordHref(hit.titn, query, network, page)}>
        <Cover src={coverPath(hit.cover)} title={hit.title} />
        <span>
          <h2>{hit.title}</h2>
          <p className="meta">{[byline, hit.series, hit.year, hit.isbn].filter(Boolean).join(" · ")}</p>
        </span>
        <span className="badge">Ver copias</span>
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

function rankLibrary(name, preferred) {
  if (preferred.includes(name)) return 3;
  if (name.toLocaleLowerCase("es").includes("vitoria")) return 2;
  return 0;
}

function countCopies(library) {
  return library.branches.reduce((total, branch) => total + branch.copies.length, 0);
}

function summary(counts) {
  return `${counts} ejemplar${counts === 1 ? "" : "es"} localizado${counts === 1 ? "" : "s"}`;
}
