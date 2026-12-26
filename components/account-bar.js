"use client";

import { backend } from "../lib/backend";
import { useAccount } from "./account-session";

export function AccountBar() {
  const { configured, user, ready, refresh } = useAccount();

  async function signOut() {
    const client = backend();
    if (client) await client.auth.signOut();
    await refresh();
  }

  if (!ready) return <p className="account-bar muted">Cuenta</p>;

  if (user) {
    return (
      <p className="account-bar">
        <span>{user.name || user.email}</span>
        <button className="ghost" type="button" onClick={signOut}>Salir</button>
      </p>
    );
  }

  return (
    <p className="account-bar">
      <a className="ghost" href="/account">{configured ? "Entrar" : "Cuenta"}</a>
    </p>
  );
}
