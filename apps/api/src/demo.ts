import type { Prisma, User } from "@prisma/client";
import { billIncludes } from "./schema/guards.js";
import { computeAndPersistSettlements } from "./schema/settlements.js";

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
