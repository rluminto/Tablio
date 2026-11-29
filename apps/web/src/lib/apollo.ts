import { ApolloClient, from, HttpLink, InMemoryCache, split } from "@apollo/client";
import { setContext } from "@apollo/client/link/context";
import { onError } from "@apollo/client/link/error";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { getMainDefinition } from "@apollo/client/utilities";
import { createClient } from "graphql-ws";
import { clearAuthToken, getAuthToken } from "./auth";
import { env } from "./env";

export function toWebSocketUrl(apiUrl: string) {
  const baseOrigin = typeof window !== "undefined" ? window.location.origin : "http://localhost";
  const url = /^https?:\/\//i.test(apiUrl)
    ? new URL(apiUrl)
    : new URL(apiUrl, baseOrigin);

  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

const authLink = setContext((_, { headers }) => {
  const token = getAuthToken();
  return {
    headers: {
      ...headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
});

const httpLink = new HttpLink({ uri: env.apiUrl });

const wsLink =
  env.enableGraphqlWs && typeof window !== "undefined" && "WebSocket" in window
    ? new GraphQLWsLink(
        createClient({
          url: toWebSocketUrl(env.apiUrl),
          lazy: true,
          retryAttempts: 5,
          connectionParams: () => {
            const token = getAuthToken();
            return token ? { Authorization: `Bearer ${token}` } : {};
          },
        }),
      )
    : null;

const transportLink = wsLink
  ? split(
      ({ query }) => {
        const definition = getMainDefinition(query);
        return definition.kind === "OperationDefinition" && definition.operation === "subscription";
      },
      wsLink,
      httpLink,
    )
  : httpLink;

/**
 * Global error link — intercepts GraphQL and network errors.
 * On UNAUTHENTICATED or 401, clears the token and redirects to /auth.
 */
const errorLink = onError(({ graphQLErrors, networkError, operation }) => {
  const token = getAuthToken();
  if (!token || operation.getContext().headers?.Authorization !== `Bearer ${token}`) return;
  if (graphQLErrors) {
    for (const err of graphQLErrors) {
      if (
        err.extensions?.code === "UNAUTHENTICATED"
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
  link: from([errorLink, authLink, transportLink]),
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
      User: { keyFields: ["id"] },
    },
  }),
  connectToDevTools: import.meta.env.DEV && import.meta.env.MODE !== "test",
  defaultOptions: {
    watchQuery: { fetchPolicy: "cache-first" },
  },
});
