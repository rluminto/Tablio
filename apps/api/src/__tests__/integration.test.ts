import { it, expect, beforeAll, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { User } from "@prisma/client";
import { billMutations } from "../schema/resolvers/bill-mutations.js";
import { itemMutations } from "../schema/resolvers/item-mutations.js";
import { randomUUID } from "crypto";
import { describeWithDatabase } from "./db-test.js";
import type { Context } from "../context.js";
import { env } from "../env.js";
import { createLoaders } from "../loaders.js";

const prisma = new PrismaClient();

describeWithDatabase("End-to-End Real World Flow", () => {
  let alice: User;
  let bob: User;
  let charlie: User;
  
  let aliceCtx: Context;
  let bobCtx: Context;
  
  let billId: string;
  let itemId: string;

  beforeAll(async () => {
    // 1. Create Accounts
    alice = await prisma.user.create({
      data: { email: `alice.test.${randomUUID()}@example.com`, name: "Alice", emailVerified: true },
    });
    bob = await prisma.user.create({
      data: { email: `bob.test.${randomUUID()}@example.com`, name: "Bob", emailVerified: true },
    });
    charlie = await prisma.user.create({
      data: { email: `charlie.test.${randomUUID()}@example.com`, name: "Charlie", emailVerified: true },
    });

    const createCtx = (user: User): Context => ({
      env,
      prisma,
      user,
      loaders: createLoaders(prisma),
    });

    aliceCtx = createCtx(alice);
    bobCtx = createCtx(bob);
  });

  afterAll(async () => {
    const userIds = [alice?.id, bob?.id, charlie?.id].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
  });

  it("1. Alice creates a new Tab (Bill)", async () => {
    const res = await billMutations.createBill(
      null,
      { input: { title: "Dinner", currency: "USD" } },
      aliceCtx
    );
    expect(res.title).toBe("Dinner");
    billId = res.id;
  });

  it("rejects a second edit based on the same bill version", async () => {
    const bill = await prisma.bill.findUniqueOrThrow({ where: { id: billId } });
    const results = await Promise.allSettled(
      ["Friday dinner", "Saturday dinner"].map((title) => billMutations.updateBill(
        null, { input: { billId, title, expectedUpdatedAt: bill.updatedAt } }, aliceCtx
      )),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results).toContainEqual(expect.objectContaining({
      status: "rejected",
      reason: expect.objectContaining({ extensions: expect.objectContaining({ code: "CONFLICT" }) }),
    }));
  });

  it("2. Bob joins the published bill", async () => {
    await billMutations.publishBill(null, { billId }, aliceCtx);
    const res = await billMutations.joinBill(
      null,
      { input: { billId, displayName: "Bob Profile" } },
      bobCtx
    );
    expect(res.userId).toBe(bob.id);
  });

  it("3. Alice adds an item to the Bill", async () => {
    const bill = await prisma.bill.findUnique({ where: { id: billId }, include: { participants: true }});
    const aliceParticipant = bill!.participants.find(p => p.userId === alice.id)!;

    const res = await itemMutations.addItem(
      null,
      { input: { billId, name: "Pizza", unitPriceCents: 2000, quantity: 1, shares: [{ participantId: aliceParticipant.id, shareWeight: 1 }] } },
      aliceCtx
    );
    expect(res.name).toBe("Pizza");
    itemId = res.id;
  });

  it("4. Alice splits the item between herself and Bob exactly 50/50", async () => {
    const bill = await prisma.bill.findUnique({ where: { id: billId }, include: { participants: true }});
    const aliceParticipant = bill!.participants.find(p => p.userId === alice.id)!;
    const bobParticipant = bill!.participants.find(p => p.userId === bob.id)!;

    const res = await itemMutations.setItemParticipants(
      null,
      {
        input: {
          itemId,
          shares: [
            { participantId: aliceParticipant.id, shareWeight: 1 },
            { participantId: bobParticipant.id, shareWeight: 1 }
          ]
        }
      },
      aliceCtx
    );
    expect(res.shares.length).toBe(2);
    expect(res.shares[0].shareWeight).toBe(1);
    expect(res.shares[1].shareWeight).toBe(1);
  });

  it("5. Alice finalizes the bill and generated settlements show Bob owes Alice $10", async () => {
    const bill = await prisma.bill.findUnique({ where: { id: billId }, include: { participants: true }});
    const aliceParticipant = bill!.participants.find(p => p.userId === alice.id)!;
    
    // First Alice pays the bill (no input wrapper)
    await billMutations.setPayer(
      null,
      { billId, participantId: aliceParticipant.id },
      aliceCtx
    );

    // Publish the bill
    await billMutations.publishBill(
      null,
      { billId },
      aliceCtx
    );

    // Finalize
    const finalized = await billMutations.finalizeBill(
      null,
      { billId },
      aliceCtx
    );

    expect(finalized.status).toBe("FINALIZED");
    
    // Settlement: Total is 2000 cents. Split 50/50 = 1000 cents each. Bob owes Alice 1000 cents.
    const settlements = await prisma.settlement.findMany({ where: { billId }});
    expect(settlements.length).toBe(1);
    expect(settlements[0].amountCents).toBe(1000);
    expect(settlements[0].toParticipantId).toBe(aliceParticipant.id);
  });
});
