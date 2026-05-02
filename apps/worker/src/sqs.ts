import { SQSClient, ReceiveMessageCommand, DeleteMessageBatchCommand, Message } from "@aws-sdk/client-sqs";
import { env } from "./env.js";
import { logger } from "./logger.js";

let client: SQSClient | null = null;

function getClient(): SQSClient {
  if (client) return client;
  client = new SQSClient({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT || undefined,
  });
  return client;
}

/**
 * Poll SQS for messages and process them with the provided handler.
 * Only successfully processed messages are deleted from the queue;
 * failed messages remain for retry / dead-letter delivery.
 *
 * @param handler  Async function invoked per message. Must throw to signal failure.
 * @param signal   Optional AbortSignal for graceful shutdown.
 */
export async function pollMessages(
  handler: (msg: Message) => Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  const sqs = getClient();

  while (!signal?.aborted) {
    const resp = await sqs.send(
      new ReceiveMessageCommand({
        QueueUrl: env.SQS_QUEUE_URL,
        WaitTimeSeconds: 10,
        MaxNumberOfMessages: 5,
        VisibilityTimeout: 30,
      }),
    );

    const messages = resp.Messages || [];
    if (messages.length === 0) {
      continue;
    }

    // Track only successfully processed messages for deletion
    const succeeded: Message[] = [];

    for (const msg of messages) {
      try {
        await handler(msg);
        succeeded.push(msg);
      } catch (err) {
        logger.error({ err, messageId: msg.MessageId }, "Message handling failed — will retry");
      }
    }

    // Only delete messages that were processed successfully
    const entries = succeeded
      .filter((m) => m.ReceiptHandle)
      .map((m) => ({ Id: m.MessageId || Math.random().toString(), ReceiptHandle: m.ReceiptHandle! }));

    if (entries.length > 0) {
      await sqs.send(new DeleteMessageBatchCommand({ QueueUrl: env.SQS_QUEUE_URL, Entries: entries }));
    }
  }

  logger.info("Polling stopped — shutdown signal received");
}
