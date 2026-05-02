import { createServer } from "http";
import { createYoga, useErrorHandler, maskError } from "graphql-yoga";
import { GraphQLError } from "graphql";
import { createContext } from "./context.js";
import { env } from "./env.js";
import { schema } from "./schema.js";
import { logger } from "./logger.js";

const yoga = createYoga({
  schema,
  context: createContext,
  landingPage: env.NODE_ENV !== "production",
  cors: {
    origin: env.allowedOriginsList.length ? env.allowedOriginsList : undefined,
    credentials: true,
  },
  maskedErrors: {
    isDev: env.NODE_ENV !== "production",
    maskError(error, message, isDev) {
      // Let GraphQLErrors (intentional user-facing errors) pass through
      if (error instanceof GraphQLError && error.extensions?.code) {
        return error;
      }
      // In production, mask unexpected errors
      return maskError(error, message, isDev);
    },
  },
  plugins: [
    useErrorHandler(({ errors }) => {
      for (const err of errors) {
        // Only log unexpected errors (not user-facing validation/auth errors)
        const gqlErr = err instanceof GraphQLError ? err : null;
        const code = gqlErr?.extensions?.code;
        const isExpected = [
          "UNAUTHENTICATED",
          "FORBIDDEN",
          "NOT_FOUND",
          "VALIDATION_ERROR",
          "BILL_FINALIZED",
          "BAD_USER_INPUT",
          "RATE_LIMITED",
        ].includes(code as string);

        if (!isExpected) {
          logger.error(
            { path: gqlErr?.path, stack: gqlErr?.originalError?.stack ?? (err instanceof Error ? err.stack : undefined) },
            gqlErr?.message ?? String(err),
          );
        }
      }
    }),
  ],
});

const server = createServer(yoga);

server.listen(env.PORT, () => {
  logger.info(`API ready on http://localhost:${env.PORT}/graphql`);
});

// ── Graceful shutdown ────────────────────────────────────
function shutdown(signal: string) {
  logger.info({ signal }, "Shutdown signal received — closing server…");
  server.close(() => {
    logger.info("Server closed");
    process.exit(0);
  });
  // Force exit after 15 s
  setTimeout(() => {
    logger.warn("Graceful shutdown timed out — forcing exit");
    process.exit(1);
  }, 15_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
