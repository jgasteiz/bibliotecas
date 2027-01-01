import { redirect } from "next/navigation";
import { placeById } from "../lib/locations.js";
import { searchHref, searchSelection } from "../lib/routes";

export default async function Home({ searchParams }) {
  const params = await searchParams;
  if (params.q || params.categoria || params.orden) {
    redirect(searchHref(String(params.q ?? ""), placeById(params.network).id, params.page, searchSelection(params)));
  }
  return (
    <section className="empty home-intro">
      <p>
        Busca un título, un autor, una serie o un ISBN. Puedes limitar la búsqueda a una sede, o buscar en las 24 bibliotecas municipales y las dos salas de préstamo de la Casa de Cultura Ignacio Aldecoa.
      </p>
    </section>
  );
}
