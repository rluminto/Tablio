import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getS3Client } from "./s3.js";
import { env } from "./env.js";
import prisma from "./prisma.js";
import { logger } from "./logger.js";
import { parseReceiptText, type ParsedLineItem } from "./receipt-parser.js";

export interface ReceiptUploadedPayload {
  billId: string;
  objectKey: string;
}

export interface ExtractedItem {
  name: string;
  unitPriceCents: number;
  quantity: number;
}

// ── S3 helpers ───────────────────────────────────────────

/**
 * Download receipt image from S3
 */
export async function downloadReceipt(objectKey: string): Promise<Buffer> {
  const s3 = getS3Client();
  const response = await s3.send(
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: objectKey,
    })
  );

  if (!response.Body) {
    throw new Error("Empty response body from S3");
  }

  const chunks: Uint8Array[] = [];
  const stream = response.Body as AsyncIterable<Uint8Array>;
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/**
 * Generate and upload thumbnail
 */
export async function generateThumbnail(objectKey: string, imageBuffer: Buffer): Promise<string> {
  const sharp = (await import("sharp")).default;

  const thumbnailBuffer = await sharp(imageBuffer)
    .resize(200, 200, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();

  const thumbnailKey = objectKey.replace(/\/([^/]+)$/, "/thumb_$1").replace(/\.[^.]+$/, ".jpg");

  const s3 = getS3Client();
  await s3.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: thumbnailKey,
      Body: thumbnailBuffer,
      ContentType: "image/jpeg",
    })
  );

  return thumbnailKey;
}

// ── Image preprocessing ──────────────────────────────────

/**
 * Preprocess the receipt image with sharp to improve OCR accuracy:
 * - Convert to greyscale
 * - Normalize contrast
 * - Sharpen text edges
 * - Output as high-quality PNG for Tesseract
 */
async function preprocessForOCR(imageBuffer: Buffer): Promise<Buffer> {
  const sharp = (await import("sharp")).default;

  return sharp(imageBuffer)
    .greyscale()
    .normalize()        // stretch histogram for better contrast
    .sharpen({ sigma: 1.5 })
    .threshold(140)     // binarize — crisp black text on white
    .png()
    .toBuffer();
}

// ── Tesseract OCR ────────────────────────────────────────

/** Lazy-loaded Tesseract worker (reused across calls) */
let tesseractWorker: Awaited<ReturnType<typeof createTesseractWorker>> | null = null;

async function createTesseractWorker() {
  const Tesseract = await import("tesseract.js");
  const worker = await Tesseract.createWorker("eng", undefined, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") {
        logger.debug({ progress: Math.round(m.progress * 100) }, "OCR progress");
      }
    },
  });
  // Optimize for receipt-like content: single column, sparse text
  await worker.setParameters({
    tessedit_pageseg_mode: "6" as any, // PSM 6: assume a single uniform block of text
  });
  return worker;
}

async function getWorker() {
  if (!tesseractWorker) {
    tesseractWorker = await createTesseractWorker();
  }
  return tesseractWorker;
}

/**
 * Run Tesseract.js OCR on a preprocessed image buffer.
 * Returns the raw recognized text and overall confidence (0-100).
 */
async function recognizeText(imageBuffer: Buffer): Promise<{ text: string; confidence: number }> {
  const worker = await getWorker();
  const { data } = await worker.recognize(imageBuffer);
  return { text: data.text, confidence: data.confidence };
}

// ── Public API ───────────────────────────────────────────

/**
 * Extract line items from a receipt image using Tesseract.js OCR.
 *
 * Pipeline:
 *   raw image → sharp preprocessing → Tesseract OCR → receipt-parser → items
 */
export async function extractLineItems(imageBuffer: Buffer): Promise<ExtractedItem[]> {
  // 1. Preprocess image for better OCR results
  const processed = await preprocessForOCR(imageBuffer);
  logger.debug({ originalBytes: imageBuffer.length, processedBytes: processed.length }, "Preprocessed image for OCR");

  // 2. Run OCR
  const { text, confidence } = await recognizeText(processed);
  logger.info({ confidence: Math.round(confidence), textLength: text.length }, "OCR recognition complete");
  logger.debug({ rawText: text }, "Raw OCR text");

  // 3. Parse structured items from raw text
  const parsedItems = parseReceiptText(text);
  logger.info({ itemCount: parsedItems.length }, "Parsed line items from OCR text");

  // 4. Map to ExtractedItem (drop parser confidence for DB storage)
  return parsedItems.map((p) => ({
    name: p.name,
    unitPriceCents: p.unitPriceCents,
    quantity: p.quantity,
  }));
}

/**
 * Process a receipt upload job
 */
export async function processReceiptUpload(payload: ReceiptUploadedPayload): Promise<void> {
  const { billId, objectKey } = payload;

  logger.info({ billId, objectKey }, "Processing receipt");

  // 1. Download the receipt image
  const imageBuffer = await downloadReceipt(objectKey);
  logger.info({ bytes: imageBuffer.length }, "Downloaded receipt");

  // 2. Generate thumbnail
  try {
    const thumbnailKey = await generateThumbnail(objectKey, imageBuffer);
    logger.info({ thumbnailKey }, "Generated thumbnail");
  } catch (err) {
    logger.error({ err }, "Thumbnail generation failed");
    // Continue even if thumbnail fails
  }

  // 3. Extract line items via OCR
  const extractedItems = await extractLineItems(imageBuffer);
  logger.info({ count: extractedItems.length }, "Extracted items");

  // 4. Store extracted items in database for user review
  if (extractedItems.length > 0) {
    await prisma.receiptItem.createMany({
      data: extractedItems.map((item) => ({
        billId,
        name: item.name,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
        source: "OCR" as const,
        applied: false,
      })),
    });
  }

  logger.info({ billId, count: extractedItems.length }, "Stored receipt items for review");
}
