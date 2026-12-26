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

  return (
    <nav className="account-bar" aria-label="Tu biblioteca">
      <a className="ghost" href="/wishlist">Deseos</a>
      <a className="ghost" href="/read">Leídos</a>
      {user ? (
        <>
          <span>{user.name || user.email}</span>
          <button className="ghost" type="button" onClick={signOut}>Salir</button>
        </>
      ) : (
        <a className="ghost" href="/account">{configured ? "Entrar" : "Cuenta"}</a>
      )}
    </nav>
  );
}
