import { Suspense } from "react";
import Script from "next/script";
import { AccountProvider } from "../components/account-session";
import { SiteNav } from "../components/site-nav";
import { ApiModeCheckbox } from "../components/api-mode-checkbox";
import { MarksProvider } from "../components/marks";
import { SearchForm } from "../components/search-form";
import { apiModeEnabled } from "../lib/api-mode.js";
import "./globals.css";

export const metadata = {
  title: "Bibliotecas · Vitoria-Gasteiz",
  description: "Fondos de las bibliotecas de Vitoria-Gasteiz.",
  applicationName: "Bibliotecas",
  appleWebApp: {
    title: "Bibliotecas",
    statusBarStyle: "default",
  },
};

export const viewport = {
  themeColor: "#1f6b56",
  colorScheme: "light",
};

export default async function RootLayout({ children }) {
  const apiMode = await apiModeEnabled();
  return (
    <html lang="es">
      <body>
        <Script id="installable-app" strategy="beforeInteractive">
          {`if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js")`}
        </Script>
        <Script id="api-mode-submit" strategy="beforeInteractive">
          {`if (!window.__apiModeSubmit) {
  window.__apiModeSubmit = true;
  document.addEventListener("change", (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.name !== "api" || !input.form) return;
    input.form.requestSubmit();
  });
}`}
        </Script>
        <AccountProvider>
        <MarksProvider>
        <Suspense fallback={<nav className="navbar" aria-label="Secciones" />}>
          <SiteNav />
        </Suspense>
        <Suspense fallback={<p className="search">Cargando la búsqueda…</p>}>
          <SearchForm apiMode={apiMode} />
        </Suspense>
        <main>{children}</main>
        <footer className="site-foot">
          <ApiModeCheckbox enabled={apiMode} />
        </footer>
        </MarksProvider>
        </AccountProvider>
      </body>
    </html>
  );
}
