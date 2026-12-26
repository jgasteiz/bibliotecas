"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { backend } from "../lib/backend";
import { useAccount } from "./account-session";

const COPY = {
  INVALID_EMAIL_OR_PASSWORD: "El correo o la contraseña no son correctos.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Ese correo ya tiene una cuenta.",
  PASSWORD_TOO_SHORT: "La contraseña tiene que tener al menos 8 caracteres.",
  PASSWORD_TOO_LONG: "La contraseña es demasiado larga.",
  EMAIL_NOT_VERIFIED: "Confirma el correo antes de entrar.",
  INVALID_EMAIL: "Escribe un correo válido.",
  over_request_rate_limit: "Demasiados intentos. Espera un momento y vuelve a probar.",
};

function messageFor(error) {
  if (!error) return "";
  if (error.status === 0) return "No se puede conectar con el servidor de cuentas.";
  if (error.code && COPY[error.code]) {
    return error.retryAfter
      ? `${COPY[error.code]} Puedes volver a intentarlo en ${error.retryAfter} segundos.`
      : COPY[error.code];
  }
  return "No se ha podido completar. Vuelve a intentarlo.";
}

export function AccountPanel() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const requested = params.get("next") ?? "";
  const returnTo = requested.startsWith("/") && !requested.startsWith("//") ? requested : "";
  const { configured, user, ready, refresh } = useAccount();
  const [mode, setMode] = useState(token ? "reset" : "sign-in");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  async function signOut() {
    const client = backend();
    if (client) await client.auth.signOut();
    await refresh();
  }

  async function onSubmit(event) {
    event.preventDefault();
    const client = backend();
    if (!client) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();
    setPending(true);
    setError("");
    setNotice("");
    try {
      if (mode === "sign-up") {
        const { error: signUpError } = await client.auth.signUp.email({
          email,
          password,
          name: name || undefined,
        });
        if (signUpError) {
          setError(messageFor(signUpError));
          return;
        }
      } else if (mode === "forgot") {
        const { error: resetError } = await client.auth.requestPasswordReset({
          email,
          redirectTo: `${location.origin}/account`,
        });
        if (resetError) {
          setError(messageFor(resetError));
          return;
        }
        setNotice("Si el correo tiene una cuenta, el enlace para cambiar la contraseña está en camino.");
        return;
      } else if (mode === "reset") {
        const { error: resetError } = await client.auth.resetPassword({
          token,
          newPassword: password,
        });
        if (resetError) {
          setError(messageFor(resetError));
          return;
        }
        setNotice("Contraseña cambiada. Entra con la nueva.");
        setMode("sign-in");
        return;
      } else {
        const { error: signInError } = await client.auth.signIn.email({ email, password });
        if (signInError) {
          setError(messageFor(signInError));
          return;
        }
      }
      await refresh();
      if (returnTo) location.assign(returnTo);
    } finally {
      setPending(false);
    }
  }

  if (!ready) return <p className="empty">Cargando la cuenta…</p>;

  if (!configured) {
    return (
      <section className="account-card">
        <h2>Cuenta</h2>
        <p>
          El servidor de cuentas no está en marcha. Arranca la base de datos local con <code>make dev-backend</code>.
        </p>
      </section>
    );
  }

  if (user && mode !== "reset") {
    return (
      <section className="account-card">
        <h2>Tu cuenta</h2>
        <p>{user.name}</p>
        <p className="meta">{user.email}</p>
        <p className="account-switch">
          <a className="ghost" href="/wishlist">Lista de deseos</a>
          <a className="ghost" href="/read">Leídos</a>
          <button className="ghost" type="button" onClick={signOut}>Salir</button>
        </p>
      </section>
    );
  }

  const title = {
    "sign-in": "Entrar",
    "sign-up": "Crear cuenta",
    forgot: "Cambiar la contraseña",
    reset: "Nueva contraseña",
  }[mode];

  return (
    <section className="account-card">
      <h2>{title}</h2>
      <form onSubmit={onSubmit}>
        {mode === "sign-up" ? (
          <label>
            Nombre
            <input name="name" autoComplete="name" maxLength={80} />
          </label>
        ) : null}
        {mode === "reset" ? null : (
          <label>
            Correo
            <input name="email" type="email" autoComplete="email" required />
          </label>
        )}
        {mode === "forgot" ? null : (
          <label>
            {mode === "reset" ? "Nueva contraseña" : "Contraseña"}
            <input
              name="password"
              type="password"
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              required
              minLength={8}
              maxLength={128}
            />
          </label>
        )}
        {error ? <p className="error" role="alert">{error}</p> : null}
        {notice ? <p className="meta" role="status">{notice}</p> : null}
        <button type="submit" disabled={pending}>
          {pending ? "Un momento…" : title}
        </button>
      </form>
      <p className="account-switch">
        {mode === "sign-in" ? (
          <>
            <button className="ghost" type="button" onClick={() => { setMode("sign-up"); setError(""); setNotice(""); }}>
              Crear cuenta
            </button>
            <button className="ghost" type="button" onClick={() => { setMode("forgot"); setError(""); setNotice(""); }}>
              Olvidé la contraseña
            </button>
          </>
        ) : (
          <button className="ghost" type="button" onClick={() => { setMode("sign-in"); setError(""); setNotice(""); }}>
            Entrar
          </button>
        )}
      </p>
    </section>
  );
}
