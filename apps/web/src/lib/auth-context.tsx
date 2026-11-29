import { gql, useApolloClient, useQuery } from "@apollo/client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getAuthToken, setAuthToken, clearAuthToken, isAuthStorageKey } from "./auth";
import { useRefetchOnFocus } from "./useRefetchOnFocus";

export const ME_QUERY = gql`
  query Me {
    me {
      id
      email
      name
      emailVerified
      isDemo
    }
  }
`;

export interface User {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
  isDemo: boolean;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (token: string) => void;
  logout: () => void;
  refetchUser: () => Promise<unknown>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const apolloClient = useApolloClient();
  const [hasToken, setHasToken] = useState(!!getAuthToken());
  const { data, loading, error, refetch } = useQuery<{ me: User | null }>(ME_QUERY, {
    fetchPolicy: "network-only",
    // Skip if no token to avoid unnecessary requests
    skip: !hasToken,
  });

  const user = hasToken ? data?.me ?? null : null;
  const isCheckingSession = hasToken && (loading || (!data && !error));
  const refetchUser = useCallback(() => refetch(), [refetch]);
  useRefetchOnFocus(refetchUser, hasToken);

  useEffect(() => {
    if (hasToken && !loading && data?.me === null) {
      clearAuthToken();
      setHasToken(false);
      void apolloClient.clearStore().catch(() => undefined);
    }
  }, [hasToken, loading, data, apolloClient]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea === window.localStorage && isAuthStorageKey(event.key)) {
        // Reload disposes the old account's queries and cache together.
        window.location.reload();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const login = useCallback(
    (token: string) => {
      setAuthToken(token);
      setHasToken(true);
    },
    [],
  );

  const logout = useCallback(() => {
    clearAuthToken();
    setHasToken(false);
    // Clear Apollo cache so next user doesn't see stale data
    void apolloClient.clearStore().catch(() => undefined);
  }, [apolloClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading: isCheckingSession,
      isAuthenticated: !!user,
      login,
      logout,
      refetchUser,
    }),
    [user, isCheckingSession, login, logout, refetchUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
