import { Suspense } from "react";
import { AccountPanel } from "../../components/account-panel";

export const metadata = {
  title: "Entrar · Bibliotecas",
  description: "Entra o crea una cuenta para las bibliotecas de Vitoria-Gasteiz.",
};

export default function SignInPage() {
  return (
    <Suspense fallback={<p className="empty">Cargando la cuenta…</p>}>
      <AccountPanel />
    </Suspense>
  );
}
