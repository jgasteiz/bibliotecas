import { redirect } from "next/navigation";
import { BetaToggle } from "../components/beta-toggle";
import { betaEnabled } from "../lib/beta.js";
import { searchHref } from "../lib/routes";

export default async function Home({ searchParams }) {
  const params = await searchParams;
  if (params.q) {
    const network = params.network === "all" ? "all" : "vitoria";
    redirect(searchHref(String(params.q), network, params.page));
  }
  const beta = await betaEnabled();
  return (
    <section className="empty home-intro">
      <p>
        Busca un título, un autor, una serie o un ISBN. Vitoria-Gasteiz incluye la red municipal y la Diputación Foral de Álava.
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
