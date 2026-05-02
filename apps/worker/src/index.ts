import { Message } from "@aws-sdk/client-sqs";
import { env } from "./env.js";
import { pollMessages } from "./sqs.js";
import { processReceiptUpload, ReceiptUploadedPayload } from "./ocr.js";
import { logger } from "./logger.js";

interface JobPayload {
  type: "RECEIPT_UPLOADED";
  data: ReceiptUploadedPayload;
}

async function handleMessage(msg: Message) {
  const body = msg.Body || "";
  logger.debug({ body }, "Received message");

  try {
    const payload = JSON.parse(body) as JobPayload;

    switch (payload.type) {
      case "RECEIPT_UPLOADED":
        await processReceiptUpload(payload.data);
        break;
      default:
        logger.warn({ type: (payload as any).type }, "Unknown job type");
    }
  } catch (err) {
    logger.error({ err }, "Failed to process message");
    throw err; // Re-throw to prevent deletion from queue
  }
}

// ── Graceful shutdown ────────────────────────────────────
const ac = new AbortController();
let shuttingDown = false;

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Shutdown signal received — draining in-flight work…");
  ac.abort();

  // Force exit after 30 s in case something hangs
  setTimeout(() => {
    logger.warn("Graceful shutdown timed out — forcing exit");
    process.exit(1);
  }, 30_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// ── Main ─────────────────────────────────────────────────
async function main() {
  logger.info({
    queue: env.SQS_QUEUE_URL,
    bucket: env.S3_BUCKET,
    env: env.NODE_ENV,
  }, "Worker starting");

  await pollMessages(handleMessage, ac.signal);
  logger.info("Worker stopped cleanly");
}

main().catch((err) => {
  logger.fatal({ err }, "Worker crashed");
  process.exit(1);
});
