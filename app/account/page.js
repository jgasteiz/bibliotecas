import { redirect } from "next/navigation";

export default async function AccountPage({ searchParams }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  const suffix = query.size ? `?${query}` : "";
  redirect(`/entrar${suffix}`);
}
