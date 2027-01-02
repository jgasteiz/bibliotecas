import { LIBRARY_DIRECTORY, mapsSearchHref, sectionLabel } from "../../lib/library-directory.js";
import { placeById } from "../../lib/locations.js";
import { searchHref } from "../../lib/routes";

export const metadata = {
  title: "Bibliotecas · Vitoria-Gasteiz",
  description: "Dirección, horario, teléfono y web de las bibliotecas de Vitoria-Gasteiz.",
};

export default function LibrariesPage() {
  return (
    <section className="libraries">
      <h2>Bibliotecas</h2>
      {LIBRARY_DIRECTORY.map((group) => (
        <section className="library-group" key={group.id}>
          <h3>{group.label}</h3>
          <ul className="library-list">
            {group.libraries.map((library) => (
              <li key={library.name}>
                <LibraryCard library={library} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

function LibraryCard({ library }) {
  return (
    <article className="library-card">
      <h4>{library.name}</h4>
      {library.notice ? <p className="library-notice">{library.notice}</p> : null}
      <dl className="library-facts">
        <div>
          <dt>Dirección</dt>
          <dd>
            <a className="library-address" href={mapsSearchHref(library)} target="_blank" rel="noreferrer">{library.address}</a>
          </dd>
        </div>
        <div>
          <dt>Teléfono</dt>
          <dd><Phones phones={library.phones} /></dd>
        </div>
        {library.hours.length ? (
          <div>
            <dt>Horario</dt>
            <dd className="library-hours">
              {library.hours.map((line) => <p key={line}>{line}</p>)}
              {library.closures ? (
                <details>
                  <summary>Cierres y festivos</summary>
                  <p>{library.closures}</p>
                </details>
              ) : null}
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Web</dt>
          <dd>
            <a href={library.website} target="_blank" rel="noreferrer">{library.websiteLabel}</a>
          </dd>
        </div>
        <div>
          <dt>Buscar</dt>
          <dd className="library-sections">
            {sectionsOf(library).map((section) => (
              <a key={section.id} href={section.href}>{section.label}</a>
            ))}
          </dd>
        </div>
      </dl>
    </article>
  );
}

function sectionsOf(library) {
  return library.places.map((id) => {
    const place = placeById(id);
    return {
      id,
      label: sectionLabel(place.label, library.places.length),
      href: searchHref("", id, 1, { sort: "novedades" }),
    };
  });
}

function Phones({ phones }) {
  return (
    <span className="library-phones">
      {phones.map((item) => {
        const digits = item.number.replace(/\D/g, "");
        const detail = [item.label, item.extension && `extensión ${item.extension}`].filter(Boolean).join(", ");
        return (
          <span key={`${item.label}-${item.extension}`}>
            <a href={`tel:+34${digits}`}>{item.number}</a>
            {detail ? <span> · {detail}</span> : null}
          </span>
        );
      })}
    </span>
  );
}
