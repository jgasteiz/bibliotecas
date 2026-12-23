import { Cover } from "./cover";
import { coverPath } from "../lib/catalogue.js";

export function RecordView({ record, network, backHref }) {
  const preferred = network?.library ?? "";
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
          <h2>{record.title}</h2>
          <p className="meta">{[record.authors.join(", "), record.publisher, record.year, record.edition, record.isbn].filter(Boolean).join(" · ")}</p>
          <p className="meta"><a className="permalink" href={record.permalink} target="_blank" rel="noreferrer">Ficha en el catálogo</a></p>
        </div>
      </article>
      {preferred && libraries.length && !libraries.some((library) => library.name === preferred) ? (
        <p className="empty">Ningún ejemplar en {preferred}.</p>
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
  const note = page.searchedAs && page.searchedAs !== page.query
    ? ` ISBN consultado como ${page.searchedAs}.`
    : "";
  const shown = page.shown < page.total
    ? `Mostrando ${page.shown} de ${page.total}`
    : `${page.total} resultado${page.total === 1 ? "" : "s"}`;

  return (
    <>
      <p className="count">{shown} en {page.network.label}.{note}</p>
      <div className="results">
        {page.results.map((hit) => <Hit key={hit.titn} hit={hit} query={page.query} network={page.network.id} />)}
      </div>
    </>
  );
}

function Hit({ hit, query, network }) {
  const byline = hit.authors.length
    ? hit.authors.slice(0, 3).join(", ") + (hit.authors.length > 3 ? ` y ${hit.authors.length - 3} más` : "")
    : hit.subtitle;
  const params = new URLSearchParams({ q: query, network });
  return (
    <a className="hit" href={`/records/${hit.titn}?${params}`}>
      <Cover src={coverPath(hit.cover)} title={hit.title} />
      <span>
        <h2>{hit.title}</h2>
        <p className="meta">{[byline, hit.year, hit.isbn].filter(Boolean).join(" · ")}</p>
      </span>
      <span className="badge">Ver copias</span>
    </a>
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
                <th>Soporte</th>
                <th>Disponibilidad</th>
              </tr>
            </thead>
            <tbody>
              {branch.copies.map((copy) => (
                <tr key={copy.barcode || `${copy.callNumber}-${copy.status}`}>
                  <td data-label="Localización">{copy.location || "—"}</td>
                  <td data-label="Signatura">{copy.callNumber || "—"}</td>
                  <td data-label="Soporte">{copy.format || "—"}</td>
                  <td data-label="Disponibilidad"><span className={`status-pill ${copy.kind}`}>{copy.status}</span></td>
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
  if (preferred && name === preferred) return 3;
  if (name.toLocaleLowerCase("es").includes("vitoria")) return 2;
  return 0;
}

function countCopies(library) {
  return library.branches.flatMap((branch) => branch.copies).reduce((counts, copy) => {
    counts[copy.kind] = (counts[copy.kind] || 0) + 1;
    counts.total += 1;
    return counts;
  }, { total: 0, available: 0, loaned: 0, pending: 0, unavailable: 0 });
}

function summary(counts) {
  const parts = [`${counts.available} disponible${counts.available === 1 ? "" : "s"}`];
  if (counts.loaned) parts.push(`${counts.loaned} prestado${counts.loaned === 1 ? "" : "s"}`);
  if (counts.pending) parts.push(`${counts.pending} en proceso`);
  if (counts.unavailable) parts.push(`${counts.unavailable} no disponible${counts.unavailable === 1 ? "" : "s"}`);
  return `${counts.total} ejemplar${counts.total === 1 ? "" : "es"} · ${parts.join(" · ")}`;
}
