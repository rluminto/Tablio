import { gql, useApolloClient, useQuery } from "@apollo/client";
import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { getAuthToken, setAuthToken, clearAuthToken } from "./auth";

export const ME_QUERY = gql`
  query Me {
    me {
      id
      email
      name
    }
  }
`;

export interface User {
  id: string;
  email: string;
  name: string | null;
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
  const { data, loading, refetch } = useQuery<{ me: User | null }>(ME_QUERY, {
    fetchPolicy: "cache-and-network",
    // Skip if no token to avoid unnecessary requests
    skip: !hasToken,
  });

  const user = data?.me ?? null;

  const login = useCallback(
    (token: string) => {
      setAuthToken(token);
      setHasToken(true);
      // refetch will now run because skip becomes false
      refetch();
    },
    [refetch],
  );

  const logout = useCallback(() => {
    clearAuthToken();
    setHasToken(false);
    // Clear Apollo cache so next user doesn't see stale data
    apolloClient.clearStore();
  }, [apolloClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated: !!user,
      login,
      logout,
      refetchUser: () => refetch(),
    }),
    [user, loading, login, logout, refetch],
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
