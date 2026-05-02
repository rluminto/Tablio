import { ApolloClient, from, HttpLink, InMemoryCache } from "@apollo/client";
import { setContext } from "@apollo/client/link/context";
import { onError } from "@apollo/client/link/error";
import { clearAuthToken, getAuthToken } from "./auth";
import { env } from "./env";

const authLink = setContext((_, { headers }) => {
  const token = getAuthToken();
  return {
    headers: {
      ...headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
});

/**
 * Global error link — intercepts GraphQL and network errors.
 * On UNAUTHENTICATED or 401, clears the token and redirects to /auth.
 */
const errorLink = onError(({ graphQLErrors, networkError }) => {
  if (graphQLErrors) {
    for (const err of graphQLErrors) {
      if (
        err.extensions?.code === "UNAUTHENTICATED" ||
        err.extensions?.code === "FORBIDDEN"
      ) {
        clearAuthToken();
        window.location.href = "/auth";
        return;
      }
    }
  }

  if (
    networkError &&
    "statusCode" in networkError &&
    (networkError as { statusCode?: number }).statusCode === 401
  ) {
    clearAuthToken();
    window.location.href = "/auth";
  }
});

export const client = new ApolloClient({
  link: from([errorLink, authLink, new HttpLink({ uri: env.apiUrl })]),
  cache: new InMemoryCache({
    typePolicies: {
      Bill: { keyFields: ["id"] },
      Item: { keyFields: ["id"] },
      ItemShare: { keyFields: ["id"] },
      BillParticipant: { keyFields: ["id"] },
      Adjustment: { keyFields: ["id"] },
      Settlement: { keyFields: ["id"] },
      Friend: { keyFields: ["id"] },
      Group: { keyFields: ["id"] },
      GroupMember: { keyFields: ["id"] },
      ReceiptItem: { keyFields: ["id"] },
      User: { keyFields: ["id"] },
    },
  }),
  connectToDevTools: import.meta.env.DEV && import.meta.env.MODE !== "test",
  defaultOptions: {
    watchQuery: { fetchPolicy: "cache-first" },
  },
});
