"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { backend } from "../lib/backend";
import { authorsOf, bookSnapshot } from "../lib/books";
import { useAccount } from "./account-session";

const MarksContext = createContext(null);

function rowToBook(row) {
  return {
    titn: row.titn,
    title: row.title,
    authors: authorsOf(row.authors),
    series: row.series,
    year: row.year,
    isbn: row.isbn,
    createdAt: row.created_at,
    kind: row.kind,
  };
}

export function MarksProvider({ children }) {
  const { user, ready: accountReady } = useAccount();
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const client = backend();
    if (!client || !user) {
      setRows([]);
      setReady(true);
      return;
    }
    const { data, error: loadError } = await client
      .from("book_marks")
      .select("titn,kind,title,authors,series,year,isbn,created_at")
      .order("created_at", { ascending: false });
    if (loadError) {
      setError("No se ha podido cargar tu lista.");
      setReady(true);
      return;
    }
    setError("");
    setRows((data ?? []).map(rowToBook));
    setReady(true);
  }, [user]);

  useEffect(() => {
    if (!accountReady) return;
    setReady(false);
    refresh();
  }, [accountReady, refresh]);

  const toggle = useCallback(async (kind, book) => {
    const client = backend();
    if (!user || !client) {
      const next = `${location.pathname}${location.search}`;
      location.assign(`/account?next=${encodeURIComponent(next)}`);
      return null;
    }
    const snapshot = bookSnapshot(book);
    const existing = rows.find((row) => row.kind === kind && row.titn === snapshot.titn);
    setError("");
    if (existing) {
      setRows((current) => current.filter((row) => row !== existing));
      const { error: deleteError } = await client
        .from("book_marks")
        .delete()
        .eq("titn", snapshot.titn)
        .eq("kind", kind);
      if (deleteError) {
        setRows((current) => [existing, ...current]);
        setError("No se ha podido quitar el libro.");
        return false;
      }
      return true;
    }
    const optimistic = { ...snapshot, kind, createdAt: new Date().toISOString() };
    setRows((current) => [optimistic, ...current]);
    const { error: insertError } = await client.from("book_marks").insert({
      titn: snapshot.titn,
      kind,
      title: snapshot.title,
      authors: snapshot.authors,
      series: snapshot.series,
      year: snapshot.year,
      isbn: snapshot.isbn,
    });
    if (insertError && insertError.code !== "23505") {
      setRows((current) => current.filter((row) => row !== optimistic));
      setError("No se ha podido guardar el libro.");
      return false;
    }
    return true;
  }, [rows, user]);

  const value = {
    ready: accountReady && ready,
    error,
    signedIn: Boolean(user),
    has: (kind, titn) => rows.some((row) => row.kind === kind && row.titn === titn),
    list: (kind) => rows.filter((row) => row.kind === kind),
    toggle,
  };

  return <MarksContext.Provider value={value}>{children}</MarksContext.Provider>;
}

export function useMarks() {
  const value = useContext(MarksContext);
  if (!value) throw new Error("useMarks must be used within MarksProvider");
  return value;
}
