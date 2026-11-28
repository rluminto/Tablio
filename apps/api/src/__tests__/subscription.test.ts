import { describe, expect, it, vi } from "vitest";
import type { Context } from "../context.js";
import { subscriptionResolvers } from "../schema/resolvers/subscription.js";

function createContext(user: Context["user"]) {
  return {
    user,
    prisma: {
      bill: {
        findUnique: vi.fn().mockResolvedValue({
          id: "bill-1",
          createdBy: user?.id,
          participants: [],
          items: [],
          adjustments: [],
          settlements: [],
        }),
      },
    },
  } as unknown as Context;
}

describe("subscription resolvers", () => {
  it("requires authentication before subscribing to bill updates", async () => {
    await expect(
      subscriptionResolvers.Subscription.billUpdated.subscribe(null, { billId: "bill-1" }, createContext(null)),
    ).rejects.toMatchObject({
      message: "You must be signed in to perform this action",
    });
  });

  it("checks bill access before subscribing to presence updates", async () => {
    const ctx = createContext({ id: "user-1", email: "newgrad@example.com", name: "New Grad" });

    await expect(
      subscriptionResolvers.Subscription.presenceUpdated.subscribe(null, { billId: "bill-1" }, ctx),
    ).resolves.toBeTruthy();
    expect(ctx.prisma.bill.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "bill-1" },
    }));
  });
});
