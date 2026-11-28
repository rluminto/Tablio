import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { reconcileReceipt, type ReceiptDraft, type ReceiptLine } from "@tablio/shared";
import { ReceiptDraftSchema } from "./contract.js";
import { extractReceipt, receiptModel } from "./extract.js";

const manifest = z.array(z.object({
  id: z.string(),
  image: z.string().regex(/^[a-z0-9-]+\.png$/),
  groundTruth: ReceiptDraftSchema,
  expectedReview: z.boolean(),
}));
const fixturesDir = new URL("../../receipt-fixtures/", import.meta.url);
const reportDir = new URL("../../../../benchmarks/receipts/", import.meta.url);
const amountFields = ["currency", "discountCents", "subtotalCents", "taxCents", "tipCents", "totalCents"] as const;

function lineKey(item: ReceiptLine) {
  const normalized = item.name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return JSON.stringify([normalized, item.quantity, item.lineTotalCents]);
}

function scoreLines(expected: ReceiptLine[], actual: ReceiptLine[]) {
  const remaining = actual.map(lineKey);
  let matched = 0;
  for (const item of expected) {
    const index = remaining.indexOf(lineKey(item));
    if (index < 0) continue;
    matched += 1;
    remaining.splice(index, 1);
  }
  return { matched, possible: Math.max(expected.length, actual.length) };
}

function score(expected: ReceiptDraft, actual: ReceiptDraft | null) {
  const amounts = amountFields.filter((field) => actual !== null && actual[field] === expected[field]).length;
  const lines = scoreLines(expected.items, actual?.items ?? []);
  return {
    exact: actual !== null && amounts === amountFields.length && lines.matched === lines.possible,
    amounts,
    lines,
  };
}

function percentile(values: number[], fraction: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * fraction) - 1] ?? null;
}

async function main() {
  const fixtures = manifest.parse(JSON.parse(await readFile(new URL("manifest.json", fixturesDir), "utf8")));
  for (const fixture of fixtures) {
    await readFile(new URL(fixture.image, fixturesDir));
    const currency = fixture.groundTruth.currency ?? "USD";
    if (reconcileReceipt(fixture.groundTruth, currency).exact === fixture.expectedReview) {
      throw new Error(`The expected review state disagrees with the ground truth for ${fixture.id}.`);
    }
  }
  if (process.argv.includes("--check-fixtures")) {
    console.log(`Validated ${fixtures.length} fixtures and expected reconciliation outcomes.`);
    return;
  }

  const key = process.env.RECEIPT_GEMINI_API_KEY?.trim();
  if (!key) throw new Error("Set RECEIPT_GEMINI_API_KEY in apps/api/.env to run the live benchmark.");
  const fixtureArg = process.argv.indexOf("--fixture");
  const selected = fixtureArg < 0 ? fixtures : fixtures.filter(({ id }) => id === process.argv[fixtureArg + 1]);
  if (!selected.length) throw new Error("Unknown receipt fixture.");

  const runs = [];
  for (const fixture of selected) {
    const currency = fixture.groundTruth.currency ?? "USD";
    const extracted = await extractReceipt({
      bytes: await readFile(new URL(fixture.image, fixturesDir)),
      mime: "image/png",
    }, currency, key);
    const reconciliation = extracted.draft ? reconcileReceipt(extracted.draft, currency) : null;
    runs.push({
      id: fixture.id,
      ...extracted,
      textAccuracy: score(fixture.groundTruth, extracted.draft),
      reconciliationExact: reconciliation?.exact ?? false,
      expectedReview: fixture.expectedReview,
      correctReviewStatus: extracted.status === (fixture.expectedReview ? "NEEDS_REVIEW" : "VERIFIED"),
    });
  }

  const measuredCosts = runs.flatMap(({ estimatedCostUsd }) => estimatedCostUsd === null ? [] : [estimatedCostUsd]);
  const lineCount = runs.reduce((sum, run) => sum + run.textAccuracy.lines.possible, 0);
  const summary = {
    attempts: runs.length,
    failed: runs.filter(({ status }) => status === "FAILED").length,
    exactReceipts: runs.filter(({ textAccuracy }) => textAccuracy.exact).length,
    exactReconciliations: runs.filter(({ reconciliationExact }) => reconciliationExact).length,
    correctReviewStatuses: runs.filter(({ correctReviewStatus }) => correctReviewStatus).length,
    monetaryAndCurrencyFieldAccuracy: runs.reduce((sum, run) => sum + run.textAccuracy.amounts, 0) / (runs.length * amountFields.length),
    lineAccuracy: runs.reduce((sum, run) => sum + run.textAccuracy.lines.matched, 0) / lineCount,
    p50LatencyMs: percentile(runs.map(({ latencyMs }) => latencyMs), 0.5),
    p95LatencyMs: percentile(runs.map(({ latencyMs }) => latencyMs), 0.95),
    costSamples: measuredCosts.length,
    averageEstimatedCostUsd: measuredCosts.length
      ? measuredCosts.reduce((sum, amount) => sum + amount, 0) / measuredCosts.length
      : null,
  };
  console.table(runs.map(({ id, status, textAccuracy, reconciliationExact, latencyMs, estimatedCostUsd, errorCode }) => ({
    id, status, exact: textAccuracy.exact, reconciled: reconciliationExact,
    latencyMs, estimatedCostUsd: estimatedCostUsd?.toFixed(6) ?? "n/a", error: errorCode ?? "",
  })));
  console.table(summary);
  if (fixtureArg < 0) {
    const ratio = (count: number) => `${count}/${summary.attempts}`;
    const cost = summary.averageEstimatedCostUsd === null ? "Unavailable" : `$${summary.averageEstimatedCostUsd.toFixed(6)}`;
    const report = [
      "# Receipt extraction benchmark", "", `Model \`${receiptModel}\` · ${new Date().toISOString()}`, "",
      "| Measure | Result |", "| --- | --- |",
      `| Exact extraction against ground truth | ${ratio(summary.exactReceipts)} |`,
      `| Exactly reconciled | ${ratio(summary.exactReconciliations)} |`,
      `| Correct review status | ${ratio(summary.correctReviewStatuses)} |`,
      `| Exact line accuracy | ${(summary.lineAccuracy * 100).toFixed(1)}% |`,
      `| Exact money and currency field accuracy | ${(summary.monetaryAndCurrencyFieldAccuracy * 100).toFixed(1)}% |`,
      `| P50 / P95 extraction latency | ${summary.p50LatencyMs} / ${summary.p95LatencyMs} ms |`,
      `| Mean estimated cost | ${cost} per scan with reported usage (${summary.costSamples}) |`,
      `| Failed attempts | ${summary.failed} |`, "",
      "Latency includes the provider request and validation. Cost uses the provider’s standard paid token rates and reported usage. Actual billing depends on the API project’s tier.",
      "This small synthetic set measures these fixtures. It is a starting point for testing photographed receipts.", "",
      "| Fixture | Status | Exact extraction | Exact reconciliation | Latency |",
      "| --- | --- | --- | --- | --- |",
      ...runs.map((run) => `| ${run.id} | ${run.status} | ${run.textAccuracy.exact ? "Yes" : "No"} | ${run.reconciliationExact ? "Yes" : "No"} | ${run.latencyMs} ms |`),
    ].join("\n");
    await mkdir(reportDir, { recursive: true });
    await writeFile(new URL("latest.json", reportDir), JSON.stringify({
      model: receiptModel, capturedAt: new Date().toISOString(), summary, runs,
    }, null, 2) + "\n");
    await writeFile(new URL("latest.md", reportDir), report + "\n");
  }
  if (summary.failed === runs.length) process.exitCode = 1;
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Receipt evaluation failed.");
  process.exitCode = 1;
});
