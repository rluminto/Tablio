import type { Prisma, User } from "@prisma/client";
import { readFile } from "node:fs/promises";
import { reconcileReceipt } from "@tablio/shared";
import { ReceiptDraftSchema, demoReceiptModel } from "./receipts/contract.js";
import { billIncludes } from "./schema/guards.js";
import { computeAndPersistSettlements } from "./schema/settlements.js";

const receiptExamples = [
  { kind: "BALANCED", fixture: "coffee", title: "Coffee run" },
  { kind: "NEEDS_REVIEW", fixture: "one-cent-off", title: "Deli lunch" },
] as const;

function demoReceiptId(ownerId: string, fixture: string) {
  return `${ownerId}-receipt-${fixture}`;
}

export async function listDemoReceiptExamples(prisma: Prisma.TransactionClient, ownerId: string) {
  const scans = await prisma.receiptScan.findMany({
    where: {
      id: { in: receiptExamples.map(({ fixture }) => demoReceiptId(ownerId, fixture)) },
      bill: { createdBy: ownerId },
    },
    select: { id: true, appliedAt: true, bill: { select: { id: true, title: true, status: true } } },
  });
  return receiptExamples.flatMap(({ kind, fixture }) => {
    const scan = scans.find(({ id }) => id === demoReceiptId(ownerId, fixture));
    return scan ? [{ ...scan.bill, kind, applied: Boolean(scan.appliedAt) }] : [];
  });
}

async function seedDemoReceipts(tx: Prisma.TransactionClient, owner: User) {
  const existing = await listDemoReceiptExamples(tx, owner.id);
  const missing = receiptExamples.filter(({ kind }) => !existing.some((example) => example.kind === kind));
  if (!missing.length) return;

  const groupId = `${owner.id}-supper`;
  const members = await tx.groupMember.findMany({
    where: { groupId },
    orderBy: { id: "asc" },
    include: { user: { select: { name: true } } },
  });
  const manifest: { id: string; groundTruth: unknown }[] = JSON.parse(
    await readFile(new URL("../receipt-fixtures/manifest.json", import.meta.url), "utf8"),
  );
  for (const { fixture, title, kind } of missing) {
    const draft = ReceiptDraftSchema.parse(manifest.find(({ id }) => id === fixture)?.groundTruth);
    const check = reconcileReceipt(draft, "USD");
    if (check.exact !== (kind === "BALANCED")) throw new Error(`Unexpected demo receipt status for ${fixture}`);

    const id = demoReceiptId(owner.id, fixture);
    const bill = await tx.bill.create({
      data: {
        groupId,
        title,
        currency: "USD",
        createdBy: owner.id,
        participants: {
          create: members.map(({ userId, displayName, user }) => ({
            id: `${id}-${userId}`, userId, displayName: displayName ?? user.name ?? "Guest",
          })),
        },
        receiptScans: {
          create: {
            id,
            extraction: draft,
            modelUsed: demoReceiptModel,
            status: check.exact ? "VERIFIED" : "NEEDS_REVIEW",
            subtotalDeltaCents: check.subtotalDeltaCents,
            totalDeltaCents: check.totalDeltaCents,
          },
        },
      },
    });
    await tx.bill.update({ where: { id: bill.id }, data: { payerParticipantId: `${id}-${owner.id}` } });
  }
}

const examples = [
  {
    key: "supper",
    group: "Saturday Supper",
    bill: "Dinner at Juniper",
    names: ["Jordan", "Sam"],
    tax: 525,
    tip: 1200,
    finalized: false,
    items: [
      { name: "Margherita pizza", unitPriceCents: 1800, quantity: 2, with: [0, 1, 2] },
      { name: "Roasted spring vegetables", unitPriceCents: 1400, quantity: 1, with: [0, 2] },
      { name: "Sparkling lemonade", unitPriceCents: 600, quantity: 2, with: [1, 2] },
    ],
  },
  {
    key: "cabin",
    group: "Cabin Weekend",
    bill: "First-night groceries",
    names: ["Taylor", "Morgan"],
    tax: 0,
    tip: 0,
    finalized: true,
    items: [
      { name: "Breakfast and coffee", unitPriceCents: 3274, quantity: 1, with: [0, 1, 2] },
      { name: "Pasta dinner supplies", unitPriceCents: 2817, quantity: 1, with: [0, 1, 2] },
    ],
  },
];

export async function seedDemoWorkspace(tx: Prisma.TransactionClient, owner: User) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${owner.id} FOR UPDATE`;
  for (const example of examples) {
    const groupId = `${owner.id}-${example.key}`;
    if (await tx.group.findUnique({ where: { id: groupId }, select: { id: true } })) continue;
    const group = await tx.group.create({
      data: {
        id: groupId,
        name: example.group,
        ownerId: owner.id,
        members: {
          create: [
            { role: "OWNER", user: { connect: { id: owner.id } }, displayName: owner.name },
            ...example.names.map((name, index) => ({
              displayName: name,
              user: {
                create: {
                  email: `${groupId}-${index}@tablio.local`,
                  name,
                  demoExpiresAt: owner.demoExpiresAt,
                },
              },
            })),
          ],
        },
      },
      include: { members: true },
    });
    const people = [owner.name ?? "Demo explorer", ...example.names];
    const bill = await tx.bill.create({
      data: {
        groupId,
        title: example.bill,
        currency: "USD",
        status: "OPEN",
        createdBy: owner.id,
        participants: {
          create: people.map((name, index) => ({
            id: `${groupId}-person-${index}`,
            displayName: name,
            userId: group.members.find((member) => member.displayName === name)?.userId ?? owner.id,
            confirmedAt: example.finalized ? new Date() : null,
          })),
        },
        adjustments: {
          create: [
            ...(example.tax ? [{ type: "TAX" as const, allocation: "SUBTOTAL" as const, amountCents: example.tax }] : []),
            ...(example.tip ? [{ type: "TIP" as const, allocation: "SUBTOTAL" as const, amountCents: example.tip }] : []),
          ],
        },
      },
    });
    for (const item of example.items) {
      await tx.item.create({
        data: {
          billId: bill.id,
          name: item.name,
          unitPriceCents: item.unitPriceCents,
          quantity: item.quantity,
          shares: {
            create: item.with.map((index) => ({ participantId: `${groupId}-person-${index}`, shareWeight: 1 })),
          },
        },
      });
    }
    const withItems = await tx.bill.update({
      where: { id: bill.id },
      data: { payerParticipantId: `${groupId}-person-0` },
      include: billIncludes,
    });
    await computeAndPersistSettlements(tx, withItems);
    if (example.finalized) {
      await tx.bill.update({ where: { id: bill.id }, data: { status: "FINALIZED" } });
    }
  }
  await seedDemoReceipts(tx, owner);
}

export async function deleteExpiredDemos(tx: Prisma.TransactionClient, now: Date) {
  const expired = { demoExpiresAt: { lte: now } };
  const expiredBills = { creator: expired };
  await tx.settlement.deleteMany({ where: { bill: expiredBills } });
  await tx.bill.updateMany({
    where: { ...expiredBills, payerParticipantId: { not: null } },
    data: { payerParticipantId: null },
  });
  await tx.bill.deleteMany({ where: expiredBills });
  await tx.group.deleteMany({ where: { owner: expired } });
  await tx.user.deleteMany({ where: expired });
}
