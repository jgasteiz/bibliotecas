"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { backend } from "../lib/backend";
import { useAccount } from "./account-session";

export function SiteNav() {
  const pathname = usePathname();
  const params = useSearchParams();
  const { user, ready, refresh } = useAccount();
  const novedades = pathname === "/novedades" || (
    pathname === "/search"
    && params.get("orden") === "novedades"
    && !params.get("q")
    && !params.get("categoria")
  );

  async function signOut() {
    const client = backend();
    if (client) await client.auth.signOut();
    await refresh();
  }

  return (
    <nav className="navbar" aria-label="Secciones">
      <div className="navbar-inner">
        <h1 className="brand"><a href="/">Bibliotecas de Vitoria-Gasteiz</a></h1>
        <div className="navbar-links">
          <a href="/novedades" aria-current={novedades ? "page" : undefined}>Novedades</a>
          {!ready ? null : user ? (
            <>
              <a href="/wishlist" aria-current={pathname === "/wishlist" ? "page" : undefined}>Deseos</a>
              <a href="/read" aria-current={pathname === "/read" ? "page" : undefined}>Leídos</a>
              <button type="button" onClick={signOut}>Salir</button>
            </>
          ) : (
            <a href="/entrar" aria-current={pathname === "/entrar" ? "page" : undefined}>Entrar</a>
          )}
        </div>
      </div>
    </nav>
  );
}
