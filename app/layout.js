import { Suspense } from "react";
import { SearchForm } from "../components/search-form";
import "./globals.css";

export const metadata = {
  title: "Bibliotecas · Vitoria-Gasteiz",
  description: "Disponibilidad en vivo del catálogo de la Red de Lectura Pública de Euskadi.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>
        <header className="top">
          <div>
            <p className="eyebrow">Red de Lectura Pública de Euskadi</p>
            <h1>Bibliotecas de Vitoria-Gasteiz</h1>
          </div>
          <p className="source">Disponibilidad en vivo del catálogo AbsysNet.</p>
        </header>
        <Suspense fallback={<p className="search">Cargando la búsqueda…</p>}>
          <SearchForm />
        </Suspense>
        <main>{children}</main>
      </body>
    </html>
  );
}
