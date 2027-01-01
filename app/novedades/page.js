import { redirect } from "next/navigation";
import { searchHref } from "../../lib/routes";

export default async function NewestRedirect({ searchParams }) {
  const params = await searchParams;
  redirect(searchHref("", "vitoria", params.page, { category: params.categoria, sort: "novedades" }));
}
