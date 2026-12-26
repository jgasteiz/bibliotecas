"use client";

import { useState } from "react";
import { useMarks } from "./marks";

const ACTIONS = [
  { kind: "wishlist", label: "Lista de deseos", short: "Deseos" },
  { kind: "read", label: "Leído", short: "Leído" },
];

export function BookActions({ book, labeled = false }) {
  const { ready, signedIn, has, toggle } = useMarks();
  const [pending, setPending] = useState("");
  const [message, setMessage] = useState("");

  async function onToggle(kind) {
    if (pending) return;
    setPending(kind);
    setMessage("");
    try {
      const saved = await toggle(kind, book);
      if (saved === false) setMessage("No se ha podido guardar.");
    } finally {
      setPending("");
    }
  }

  return (
    <div className="mark-actions">
      {ACTIONS.map((action) => {
        const active = has(action.kind, book.titn);
        const name = labeled ? action.label : action.short;
        return (
          <button
            key={action.kind}
            className={active ? "mark-button on" : "mark-button"}
            type="button"
            aria-pressed={active}
            aria-label={active ? `Quitar de ${action.label}` : action.label}
            title={action.label}
            disabled={(signedIn && !ready) || pending === action.kind}
            onClick={() => onToggle(action.kind)}
          >
            {action.kind === "wishlist" ? <BookmarkIcon /> : <ReadIcon />}
            {labeled ? <span>{name}</span> : <span className="mark-label">{name}</span>}
          </button>
        );
      })}
      {message ? <p className="mark-error" role="alert">{message}</p> : null}
    </div>
  );
}

function BookmarkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M6.5 3.8h11a1 1 0 0 1 1 1V20l-6.5-3.6L5.5 20V4.8a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function ReadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M5 12.5l4.2 4.2L19 7.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
