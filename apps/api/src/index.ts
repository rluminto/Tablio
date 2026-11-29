import { createServer } from "http";
import { randomUUID } from "crypto";
import { createYoga, useErrorHandler, maskError } from "graphql-yoga";
import { GraphQLError } from "graphql";
import { useServer } from "graphql-ws/use/ws";
import { WebSocketServer } from "ws";
import { ZodError } from "zod";
import { createContext } from "./context.js";
import { buildErrorTelemetryPayload, forwardErrorTelemetry } from "./error-telemetry.js";
import { env } from "./env.js";
import { createGracefulShutdown } from "./graceful-shutdown.js";
import { schema } from "./schema.js";
import { logger } from "./logger.js";
import { prisma } from "./prisma.js";
import { applySecurityHeaders } from "./security-headers.js";
import { productionWebApp } from "./web-app.js";
import { handleReceiptScan, receiptScanPath } from "./receipts/http.js";

const webApp = env.NODE_ENV === "production" ? productionWebApp() : null;
const expectedCodes = new Set([
  "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "VALIDATION_ERROR",
  "BILL_FINALIZED", "BAD_USER_INPUT", "RATE_LIMITED", "CONFLICT", "EMAIL_UNAVAILABLE",
]);

const yoga = createYoga({
  schema,
  context: createContext,
  landingPage: env.NODE_ENV !== "production",
  graphiql: env.NODE_ENV !== "production",
  cors: (request) => {
    const origin = request.headers.get("origin");
    return origin && env.allowedOriginsList.includes(origin) ? { origin, credentials: false } : false;
  },
  maskedErrors: {
    isDev: env.NODE_ENV !== "production",
    maskError(error, message, isDev) {
      if (error instanceof GraphQLError) {
        if (error.originalError instanceof ZodError) {
          const issue = error.originalError.issues[0];
          return new GraphQLError(issue?.message ?? "Check the information you entered", {
            path: error.path,
            extensions: { code: "VALIDATION_ERROR", field: issue?.path.join(".") },
          });
        }
        if (expectedCodes.has(String(error.extensions.code))) return error;
      }
      return maskError(error, message, isDev);
    },
  },
  plugins: [
    useErrorHandler(({ errors }) => {
      for (const err of errors) {
        // Only log unexpected errors (not user-facing validation/auth errors)
        const gqlErr = err instanceof GraphQLError ? err : null;
        const code = gqlErr?.extensions?.code;
        const isExpected = expectedCodes.has(String(code)) || gqlErr?.originalError instanceof ZodError;

        if (!isExpected) {
          const message = gqlErr?.message ?? String(err);
          const payload = buildErrorTelemetryPayload(env, {
            event: "server_error",
            message,
            path: gqlErr?.path,
            stack: gqlErr?.originalError?.stack ?? (err instanceof Error ? err.stack : undefined),
          });

          logger.error(payload, message);
          void forwardErrorTelemetry(env, payload);
        }
      }
    }),
  ],
});

const server = createServer((req, res) => {
  const startedAt = Date.now();
  const incomingRequestId = req.headers["x-request-id"];
  const requestId = Array.isArray(incomingRequestId)
    ? incomingRequestId[0]
    : incomingRequestId || randomUUID();

  res.setHeader("x-request-id", requestId);
  applySecurityHeaders(res, env);

  res.on("finish", () => {
    logger.info(
      {
        requestId,
        method: req.method,
        path: req.url?.split("?")[0],
        statusCode: res.statusCode,
        durationMs: Date.now() - startedAt,
      },
      "request completed",
    );
  });

  const pathname = req.url?.split("?")[0] ?? "/";
  if (pathname === receiptScanPath) {
    void handleReceiptScan(req, res);
    return;
  }
  const probe = req.method === "GET" || req.method === "HEAD";
  if (pathname === "/health" && probe) {
    res.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
    return;
  }
  if (pathname === "/ready" && probe) {
    res.setHeader("Content-Type", "application/json");
    void prisma.$queryRaw`SELECT 1`.then(
      () => res.writeHead(200).end('{"ok":true}'),
      () => res.writeHead(503).end('{"ok":false}'),
    );
    return;
  }
  if (webApp?.(pathname, req, res)) return;
  void yoga(req, res);
});

const wsServer = env.ENABLE_GRAPHQL_WS ? new WebSocketServer({
  server,
  path: "/graphql",
}) : null;

const wsCleanup = wsServer ? useServer(
  {
    schema,
    context: (ctx) => {
      const headers = new Headers();
      const params = ctx.connectionParams ?? {};
      const authorization = params.Authorization ?? params.authorization;
      if (typeof authorization === "string") {
        headers.set("authorization", authorization);
      }

      return createContext({
        request: new Request(`http://localhost:${env.PORT}/graphql`, { headers }),
      });
    },
  },
  wsServer,
) : null;

server.listen(env.PORT, () => {
  logger.info(`API ready on http://localhost:${env.PORT}/graphql`);
});

const shutdown = createGracefulShutdown({
  logger,
  disposeWebSockets: async () => { await wsCleanup?.dispose(); },
  closeHttpServer: () =>
    new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    }),
  disconnectPrisma: () => prisma.$disconnect(),
  exit: (code) => process.exit(code),
});

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
