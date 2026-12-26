"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { backend, backendConfig } from "../lib/backend";

const AccountContext = createContext(null);

export function AccountProvider({ children }) {
  const configured = Boolean(backendConfig());
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!configured);

  const refresh = useCallback(async () => {
    const client = backend();
    if (!client) {
      setUser(null);
      setReady(true);
      return null;
    }
    const { data } = await client.auth.getSession();
    const next = data.session?.user ?? null;
    setUser(next);
    setReady(true);
    return next;
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <AccountContext.Provider value={{ configured, user, ready, refresh }}>
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount() {
  const value = useContext(AccountContext);
  if (!value) throw new Error("useAccount must be used within AccountProvider");
  return value;
}
