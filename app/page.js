import { redirect } from "next/navigation";
import { BetaToggle } from "../components/beta-toggle";
import { betaEnabled } from "../lib/beta.js";
import { placeById } from "../lib/locations.js";
import { searchHref } from "../lib/routes";

export default async function Home({ searchParams }) {
  const params = await searchParams;
  if (params.q) {
    redirect(searchHref(String(params.q), placeById(params.network).id, params.page));
  }
  const beta = await betaEnabled();
  return (
    <section className="empty home-intro">
      <p>
        Busca un título, un autor, una serie o un ISBN. Puedes limitar la búsqueda a una sede, o buscar en las 24 bibliotecas municipales y las dos salas de préstamo de la Casa de Cultura Ignacio Aldecoa.
      </p>
      <BetaToggle enabled={beta} labeled />
      <p className="source">
        {beta
          ? "Beta activo. Las búsquedas y las fichas salen de la base de datos local, no del catálogo en línea."
          : "Beta apagado. Las búsquedas y las fichas salen del catálogo en línea."}
      </p>
    </section>
  );
}
