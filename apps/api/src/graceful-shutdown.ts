type ShutdownLogger = {
  info: (dataOrMessage: unknown, message?: string) => void;
  warn: (dataOrMessage: unknown, message?: string) => void;
};

type TimeoutHandle = {
  unref?: () => void;
};

type GracefulShutdownOptions = {
  logger: ShutdownLogger;
  disposeWebSockets: () => Promise<void> | void;
  closeHttpServer: () => Promise<void>;
  disconnectPrisma: () => Promise<void>;
  exit: (code: number) => void;
  setTimeoutFn?: (callback: () => void, ms: number) => TimeoutHandle;
  clearTimeoutFn?: (handle: TimeoutHandle) => void;
  timeoutMs?: number;
};

function errorLogPayload(error: unknown) {
  return {
    stack: error instanceof Error ? error.stack : undefined,
  };
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function createGracefulShutdown({
  logger,
  disposeWebSockets,
  closeHttpServer,
  disconnectPrisma,
  exit,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  timeoutMs = 15_000,
}: GracefulShutdownOptions) {
  let shuttingDown = false;

  return async function shutdown(signal: string) {
    if (shuttingDown) {
      logger.warn({ signal }, "Shutdown already in progress");
      return;
    }

    shuttingDown = true;
    let exitCode = 0;
    logger.info({ signal }, "Shutdown signal received - closing server");

    const timeoutHandle = setTimeoutFn(() => {
      logger.warn("Graceful shutdown timed out - forcing exit");
      exit(1);
    }, timeoutMs);
    timeoutHandle.unref?.();

    try {
      await disposeWebSockets();
    } catch (error: unknown) {
      exitCode = 1;
      logger.warn(errorLogPayload(error), errorMessage(error, "WebSocket cleanup failed"));
    }

    try {
      await closeHttpServer();
    } catch (error: unknown) {
      exitCode = 1;
      logger.warn(errorLogPayload(error), errorMessage(error, "HTTP server cleanup failed"));
    }

    try {
      await disconnectPrisma();
      logger.info("Database connection closed");
    } catch (error: unknown) {
      exitCode = 1;
      logger.warn(errorLogPayload(error), errorMessage(error, "Database cleanup failed"));
    }

    clearTimeoutFn(timeoutHandle);
    logger.info("Server closed");
    exit(exitCode);
  };
}
