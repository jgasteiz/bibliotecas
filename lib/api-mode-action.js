"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { API_COOKIE } from "./api-mode.js";

const COOKIE = { path: "/", sameSite: "lax" };

export async function setApiMode(formData) {
  const store = await cookies();
  if (formData.get("api") === "1") {
    store.set(API_COOKIE, "1", { ...COOKIE, maxAge: 31536000 });
  } else {
    store.set(API_COOKIE, "", { ...COOKIE, maxAge: 0 });
  }
  store.set("catalogue-beta", "", { ...COOKIE, maxAge: 0 });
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
