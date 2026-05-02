import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";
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

export interface ReceiptUploadedMessage {
  type: "RECEIPT_UPLOADED";
  data: {
    billId: string;
    objectKey: string;
  };
}

export async function publishReceiptUploaded(billId: string, objectKey: string): Promise<void> {
  if (!env.SQS_QUEUE_URL) {
    logger.warn("SQS_QUEUE_URL not configured, skipping message publish");
    return;
  }

  const sqs = getClient();
  const message: ReceiptUploadedMessage = {
    type: "RECEIPT_UPLOADED",
    data: { billId, objectKey },
  };

  await sqs.send(
    new SendMessageCommand({
      QueueUrl: env.SQS_QUEUE_URL,
      MessageBody: JSON.stringify(message),
    })
  );

  logger.info({ billId }, "Published RECEIPT_UPLOADED message");
}
