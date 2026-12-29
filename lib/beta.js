export const BETA_COOKIE = "catalogue-beta";

export function betaFromCookieHeader(header) {
  return new RegExp(`(?:^|;\\s*)${BETA_COOKIE}=1(?:;|$)`).test(header ?? "");
}

export async function betaEnabled() {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  return store.get(BETA_COOKIE)?.value === "1";
}
