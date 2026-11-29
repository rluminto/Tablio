import type { IncomingMessage, ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { GraphQLError } from "graphql";
import { maxReceiptBytes, receiptMimeTypes } from "@tablio/shared";
import { createContextForAuthorization } from "../context.js";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { requireBillOpen } from "../schema/guards.js";
import { matchesReceiptMime, type ReceiptMimeType } from "./contract.js";
import { scanReceipt } from "./service.js";

export const receiptScanPath = "/api/receipts/scan";
const sampleImage = new URL("../../receipt-fixtures/dinner.png", import.meta.url);

class UploadError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function readImage(req: IncomingMessage): Promise<Buffer> {
  if (Number(req.headers["content-length"]) > maxReceiptBytes) {
    throw new UploadError("Choose an image under 2 MB.", 413);
  }
  let length = 0;
  const chunks: Buffer[] = [];
  for await (const buffer of req.iterator({ destroyOnReturn: false })) {
    const chunk = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    length += chunk.length;
    if (length > maxReceiptBytes) throw new UploadError("Choose an image under 2 MB.", 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

function sendJson(res: ServerResponse, status: number, data: object) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(data));
}

const graphErrorStatus: Record<string, number> = {
  UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, BILL_FINALIZED: 409, CONFLICT: 409, RATE_LIMITED: 429,
  RECEIPT_UNAVAILABLE: 503, VALIDATION_ERROR: 400,
};

export async function handleReceiptScan(req: IncomingMessage, res: ServerResponse) {
  try {
    const origin = req.headers.origin;
    if (origin) {
      if (!env.allowedOriginsList.includes(origin)) throw new UploadError("This origin is not allowed.", 403);
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Methods": "POST",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
      }).end();
      return;
    }
    if (req.method !== "POST") throw new UploadError("Use POST to scan a receipt.", 405);
    const url = new URL(req.url ?? "", "http://localhost");
    const billId = url.searchParams.get("billId") ?? "";
    if (!/^[\w-]{1,100}$/.test(billId)) throw new UploadError("Select a bill.", 400);
    const ctx = await createContextForAuthorization(req.headers.authorization ?? "");
    const { bill } = await requireBillOpen(billId, ctx);
    if (!env.RECEIPT_GEMINI_API_KEY) throw new UploadError("Receipt scanning is unavailable.", 503);

    const sample = url.searchParams.get("sample") === "true";
    if (sample && bill.currency !== "USD") {
      throw new UploadError("The bundled sample receipt is in USD.", 400);
    }
    if (sample && (Number(req.headers["content-length"]) > 0 || req.headers["transfer-encoding"])) {
      throw new UploadError("The sample scan does not accept a file.", 400);
    }
    const mime = sample ? "image/png" : req.headers["content-type"];
    if (!sample && env.RECEIPT_SCAN_MODE !== "upload") {
      throw new UploadError("This demo scans the bundled sample receipt.", 403);
    }
    if (!mime || !receiptMimeTypes.includes(mime as ReceiptMimeType)) {
      throw new UploadError("Choose a JPEG, PNG, or WebP image.", 415);
    }
    const image = sample ? await readFile(sampleImage) : await readImage(req);
    if (!matchesReceiptMime(image, mime as ReceiptMimeType)) throw new UploadError("That file is not a supported image.", 415);
    const id = await scanReceipt(ctx, billId, { bytes: image, mime: mime as ReceiptMimeType });
    sendJson(res, 200, { id });
  } catch (error) {
    if (res.destroyed) return;
    if (!req.complete) res.setHeader("Connection", "close");
    req.resume();
    const code = error instanceof GraphQLError ? String(error.extensions.code) : "";
    const status = error instanceof UploadError ? error.status : graphErrorStatus[code] ?? 500;
    if (status === 500) logger.error({ code: "RECEIPT_SCAN_HANDLER" }, "Receipt scan request failed");
    sendJson(res, status, { message: status !== 500 && error instanceof Error ? error.message : "Couldn’t scan this receipt. Try again." });
  }
}
