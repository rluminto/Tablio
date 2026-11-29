import { gql, useApolloClient, useQuery } from "@apollo/client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getAuthToken, setAuthToken, clearAuthToken } from "./auth";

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
  refetchUser: () => void;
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

  useEffect(() => {
    if (hasToken && !loading && data?.me === null) {
      clearAuthToken();
      setHasToken(false);
    }
  }, [hasToken, loading, data]);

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
      refetchUser: () => refetch(),
    }),
    [user, isCheckingSession, login, logout, refetch],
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
