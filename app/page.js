import { redirect } from "next/navigation";
import { searchHref } from "../lib/routes";

export default async function Home({ searchParams }) {
  const params = await searchParams;
  if (params.q) {
    const network = params.network === "all" ? "all" : "vitoria";
    redirect(searchHref(String(params.q), network, params.page));
  }
  return (
    <p className="empty">
      Busca un título, un autor, una serie o un ISBN. La red municipal es la del Ayuntamiento de Vitoria-Gasteiz.
    </p>
  );
}
