import { Suspense } from "react";
import Script from "next/script";
import { AccountBar } from "../components/account-bar";
import { AccountProvider } from "../components/account-session";
import { BetaToggle } from "../components/beta-toggle";
import { MarksProvider } from "../components/marks";
import { SearchForm } from "../components/search-form";
import { betaEnabled } from "../lib/beta.js";
import "./globals.css";

export const metadata = {
  title: "Bibliotecas · Vitoria-Gasteiz",
  description: "Fondos de la Red de Lectura Pública de Euskadi.",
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
  const beta = await betaEnabled();
  return (
    <html lang="es">
      <body>
        <Script id="installable-app" strategy="beforeInteractive">
          {`if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js")`}
        </Script>
        <AccountProvider>
        <MarksProvider>
        <header className="top">
          <div>
            <p className="eyebrow">Red de Lectura Pública de Euskadi</p>
            <h1><a href="/">Bibliotecas de Vitoria-Gasteiz</a></h1>
          </div>
          <div className="top-side">
            <AccountBar />
            <BetaToggle enabled={beta} />
            <p className="source">{beta ? "Beta: el catálogo local." : "Fondos del catálogo de la Red de Lectura Pública."}</p>
          </div>
        </header>
        <Suspense fallback={<p className="search">Cargando la búsqueda…</p>}>
          <SearchForm beta={beta} />
        </Suspense>
        <main>{children}</main>
        </MarksProvider>
        </AccountProvider>
      </body>
    </html>
  );
}
