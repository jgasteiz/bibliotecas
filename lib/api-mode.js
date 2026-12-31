export const API_COOKIE = "catalogue-api";

export function apiModeFromValue(value) {
  return value === "1";
}

export async function apiModeEnabled() {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  return apiModeFromValue(store.get(API_COOKIE)?.value);
}
