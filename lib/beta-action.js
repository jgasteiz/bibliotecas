"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { BETA_COOKIE } from "./beta.js";

export async function setBeta(formData) {
  const store = await cookies();
  const turningOn = formData.get("enabled") !== "1";
  if (turningOn) {
    store.set(BETA_COOKIE, "1", { path: "/", maxAge: 31536000, sameSite: "lax" });
  } else {
    store.set(BETA_COOKIE, "", { path: "/", maxAge: 0, sameSite: "lax" });
  }
  redirect(returnPath(await headers()));
}

function returnPath(headerStore) {
  const referer = headerStore.get("referer");
  if (!referer) return "/";
  try {
    const url = new URL(referer);
    const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
    if (host && url.host !== host) return "/";
    if (!url.pathname.startsWith("/") || url.pathname.startsWith("//")) return "/";
    return `${url.pathname}${url.search}`;
  } catch {
    return "/";
  }
}
