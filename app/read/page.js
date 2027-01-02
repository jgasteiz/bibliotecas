import { redirect } from "next/navigation";

export default async function ReadRedirect({ searchParams }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  redirect(`/account/read${query.size ? `?${query}` : ""}`);
}
