import { redirect } from "next/navigation";

export default async function Home({ searchParams }) {
  const params = await searchParams;
  if (params.q) {
    const network = params.network === "all" ? "all" : "vitoria";
    redirect(`/search?q=${encodeURIComponent(params.q)}&network=${network}`);
  }
  return (
    <p className="empty">
      Busca un título, un autor, una serie o un ISBN. La red municipal es la del Ayuntamiento de Vitoria-Gasteiz.
    </p>
  );
}
