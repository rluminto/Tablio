import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { createYoga } from "graphql-yoga";
import { schema } from "../schema.js";
import { createContext, Context } from "../context.js";
import { PrismaClient } from "@prisma/client";
import { createAccountToken, hashAccountToken, hashPassword, signToken } from "../auth.js";
import { env } from "../env.js";
import { describeWithDatabase } from "./db-test.js";

const prisma = new PrismaClient();

type GraphQLErrorResult = {
  extensions?: {
    code?: string;
  };
};

type GraphQLResult<TData> = {
  data?: TData;
  errors?: GraphQLErrorResult[];
};

function createTestYoga() {
  return createYoga<Context>({
    schema,
    context: async (req) => {
      const ctx = await createContext(req);
      return ctx;
    },
    maskedErrors: false,
  });
}

async function executeGraphQL<TData = Record<string, unknown>>(
  yoga: ReturnType<typeof createTestYoga>,
  query: string,
  variables?: Record<string, unknown>,
  token?: string,
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await yoga.fetch("http://localhost:4000/graphql", {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables }),
  });

  const json = await response.json();
  return json as GraphQLResult<TData>;
}

function expectGraphQLData<TData>(result: GraphQLResult<TData>): TData {
  expect(result.errors).toBeUndefined();
  if (!result.data) {
    throw new Error("Expected GraphQL response data");
  }
  return result.data;
}

describeWithDatabase("GraphQL API", () => {
  let yoga: ReturnType<typeof createTestYoga>;
  let testBillId: string;
  let testParticipantId: string;
  let testItemId: string;
  let testUserId: string;
  let authToken: string;

  beforeAll(async () => {
    yoga = createTestYoga();
    const passwordHash = await hashPassword("testpassword123");
    const user = await prisma.user.create({
      data: {
        email: `test-${Date.now()}@tablio.local`,
        name: "Test User",
        passwordHash,
      },
    });
    testUserId = user.id;
    authToken = signToken({ id: user.id, email: user.email, name: user.name }, env.JWT_SECRET);
  });

  afterAll(async () => {
    // Cleanup — cascade deletes handle child records now
    if (testBillId) {
      try {
        // Must clear payer reference before deleting participants
        await prisma.bill.update({ where: { id: testBillId }, data: { payerParticipantId: null } });
        await prisma.bill.delete({ where: { id: testBillId } });
      } catch {
        // Ignore cleanup errors
      }
    }
    if (testUserId) {
      try {
        await prisma.user.delete({ where: { id: testUserId } });
      } catch {
        // Ignore cleanup errors
      }
    }
    await prisma.$disconnect();
  });

  describe("Health Query", () => {
    it("returns health status", async () => {
      const result = await executeGraphQL<{ health: { ok: boolean; now: string } }>(yoga, `{ health { ok now } }`);
      expect(result.errors).toBeUndefined();
      expect(result.data?.health.ok).toBe(true);
      expect(result.data?.health.now).toBeDefined();
    });
  });

  it("consumes a password reset once and invalidates every older signed session", async () => {
    const resetToken = createAccountToken();
    const user = await prisma.user.create({
      data: {
        email: `reset-${resetToken.slice(0, 12).toLowerCase()}@example.com`,
        passwordHash: await hashPassword("old-test-password"),
        passwordResetTokenHash: hashAccountToken(resetToken),
        passwordResetExpiresAt: new Date(Date.now() + 60_000),
      },
    });

    try {
      const before = [signToken(user, env.JWT_SECRET), signToken({ id: user.id, email: user.email }, env.JWT_SECRET)];
      for (const token of before) {
        expect(expectGraphQLData(await executeGraphQL(yoga, "{ me { id } }", undefined, token))).toEqual({ me: { id: user.id } });
      }
      const reset = "mutation Reset($input: ResetPasswordInput!) { resetPassword(input: $input) }";
      const input = { token: resetToken, password: "new-test-password" };
      const attempts = await Promise.all([executeGraphQL(yoga, reset, { input }), executeGraphQL(yoga, reset, { input })]);
      expect(attempts.filter((result) => result.data?.resetPassword)).toHaveLength(1);
      expect(attempts.filter((result) => result.errors?.[0].extensions?.code === "VALIDATION_ERROR")).toHaveLength(1);
      for (const token of before) {
        expect(expectGraphQLData(await executeGraphQL(yoga, "{ me { id } }", undefined, token))).toEqual({ me: null });
        expect((await executeGraphQL(yoga, "{ bills { id } }", undefined, token)).errors?.[0].extensions?.code).toBe("UNAUTHENTICATED");
      }
      const signIn = "mutation SignIn($input: SignInInput!) { signIn(input: $input) { token } }";
      const result = await executeGraphQL<{ signIn: { token: string } }>(yoga, signIn, {
        input: { email: user.email, password: input.password },
      });
      const token = expectGraphQLData(result).signIn.token;
      expect(expectGraphQLData(await executeGraphQL(yoga, "{ me { id } }", undefined, token))).toEqual({ me: { id: user.id } });
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  describe("Bill CRUD", () => {
    it("creates a bill", async () => {
      const result = await executeGraphQL<{
        createBill: {
          id: string;
          title: string;
          status: string;
          participants: Array<{ id: string; displayName: string }>;
        };
      }>(yoga, `
        mutation CreateBill($input: CreateBillInput!) {
          createBill(input: $input) {
            id
            title
            currency
            status
            participants { id displayName }
          }
        }
      `, {
        input: {
          title: "Test Dinner",
          currency: "USD",
          roundingStrategy: "CENT",
          creatorDisplayName: "Test Host",
        },
      }, authToken);

      const data = expectGraphQLData(result);
      expect(data.createBill.title).toBe("Test Dinner");
      expect(data.createBill.status).toBe("DRAFT");
      expect(data.createBill.participants.length).toBe(1);
      expect(data.createBill.participants[0].displayName).toBe("Test Host");

      testBillId = data.createBill.id;
      testParticipantId = data.createBill.participants[0].id;
    });

    it("queries a bill by ID", async () => {
      const result = await executeGraphQL<{
        bill: {
          id: string;
          title: string;
          participants: Array<{ id: string; displayName: string }>;
        };
      }>(yoga, `
        query Bill($id: ID!) {
          bill(id: $id) {
            id
            title
            participants { id displayName }
          }
        }
      `, { id: testBillId }, authToken);

      expect(result.errors).toBeUndefined();
      expect(result.data?.bill.id).toBe(testBillId);
      expect(result.data?.bill.title).toBe("Test Dinner");
    });

    it("joins a bill", async () => {
      const result = await executeGraphQL<{ joinBill: { id: string; displayName: string; billId: string } }>(yoga, `
        mutation JoinBill($input: JoinBillInput!) {
          joinBill(input: $input) {
            id
            displayName
            billId
          }
        }
      `, {
        input: {
          billId: testBillId,
          displayName: "Test Guest",
        },
      }, authToken);

      expect(result.errors).toBeUndefined();
      expect(result.data?.joinBill.displayName).toBe("Test Guest");
    });
  });

  describe("Items", () => {
    it("adds an item", async () => {
      const result = await executeGraphQL<{
        addItem: {
          id: string;
          name: string;
          unitPriceCents: number;
          quantity: number;
          shares: Array<{ participantId: string; shareWeight: number }>;
        };
      }>(yoga, `
        mutation AddItem($input: AddItemInput!) {
          addItem(input: $input) {
            id
            name
            unitPriceCents
            quantity
            shares { participantId shareWeight }
          }
        }
      `, {
        input: {
          billId: testBillId,
          name: "Pizza",
          unitPriceCents: 2000,
          quantity: 1,
          shares: [{ participantId: testParticipantId, shareWeight: 1 }],
        },
      }, authToken);

      const data = expectGraphQLData(result);
      expect(data.addItem.name).toBe("Pizza");
      expect(data.addItem.unitPriceCents).toBe(2000);
      testItemId = data.addItem.id;
    });

    it("updates an item", async () => {
      const result = await executeGraphQL<{ updateItem: { id: string; name: string; unitPriceCents: number } }>(yoga, `
        mutation UpdateItem($input: UpdateItemInput!) {
          updateItem(input: $input) {
            id
            name
            unitPriceCents
          }
        }
      `, {
        input: {
          itemId: testItemId,
          name: "Large Pizza",
          unitPriceCents: 2500,
        },
      }, authToken);

      expect(result.errors).toBeUndefined();
      expect(result.data?.updateItem.name).toBe("Large Pizza");
      expect(result.data?.updateItem.unitPriceCents).toBe(2500);
    });

    it("sets item participants", async () => {
      const result = await executeGraphQL<{
        setItemParticipants: {
          id: string;
          shares: Array<{ participantId: string; shareWeight: number }>;
        };
      }>(yoga, `
        mutation SetItemParticipants($input: SetItemParticipantsInput!) {
          setItemParticipants(input: $input) {
            id
            shares { participantId shareWeight }
          }
        }
      `, {
        input: {
          itemId: testItemId,
          shares: [{ participantId: testParticipantId, shareWeight: 2 }],
        },
      }, authToken);

      expect(result.errors).toBeUndefined();
      expect(result.data?.setItemParticipants.shares[0].shareWeight).toBe(2);
    });
  });

  describe("Adjustments", () => {
    it("sets adjustments", async () => {
      const result = await executeGraphQL<{
        setAdjustments: Array<{
          id: string;
          type: string;
          amountCents: number;
          allocation: string;
        }>;
      }>(yoga, `
        mutation SetAdjustments($input: SetAdjustmentsInput!) {
          setAdjustments(input: $input) {
            id
            type
            amountCents
            allocation
          }
        }
      `, {
        input: {
          billId: testBillId,
          adjustments: [
            { type: "TAX", amountCents: 200, allocation: "SUBTOTAL" },
            { type: "TIP", amountCents: 400, allocation: "EVEN" },
          ],
        },
      }, authToken);

      expect(result.errors).toBeUndefined();
      expect(result.data?.setAdjustments.length).toBe(2);
    });
  });

  describe("Settlement", () => {
    it("sets payer", async () => {
      const result = await executeGraphQL<{ setPayer: { id: string; payerParticipantId: string } }>(yoga, `
        mutation SetPayer($billId: ID!, $participantId: ID!) {
          setPayer(billId: $billId, participantId: $participantId) {
            id
            payerParticipantId
          }
        }
      `, {
        billId: testBillId,
        participantId: testParticipantId,
      }, authToken);

      expect(result.errors).toBeUndefined();
      expect(result.data?.setPayer.payerParticipantId).toBe(testParticipantId);
    });

    it("computes settlement", async () => {
      const result = await executeGraphQL<{
        computeSettlement: Array<{
          id: string;
          fromParticipantId: string;
          toParticipantId: string;
          amountCents: number;
        }>;
      }>(yoga, `
        mutation ComputeSettlement($billId: ID!) {
          computeSettlement(billId: $billId) {
            id
            fromParticipantId
            toParticipantId
            amountCents
          }
        }
      `, { billId: testBillId }, authToken);

      expect(result.errors).toBeUndefined();
      // Settlement may be empty if only one participant has positive share
      expect(result.data?.computeSettlement).toBeDefined();
    });
  });

  describe("Bill Status", () => {
    it("starts as a draft and can be published", async () => {
      // publish the draft
      const pub = await executeGraphQL<{ publishBill: { id: string; status: string } }>(yoga, `
        mutation PublishBill($billId: ID!) {
          publishBill(billId: $billId) { id status }
        }
      `, { billId: testBillId }, authToken);
      expect(pub.errors).toBeUndefined();
      expect(pub.data?.publishBill.status).toBe("OPEN");
    });

    it("finalizes a bill", async () => {
      const result = await executeGraphQL<{ finalizeBill: { id: string; status: string } }>(yoga, `
        mutation FinalizeBill($billId: ID!) {
          finalizeBill(billId: $billId) {
            id
            status
          }
        }
      `, { billId: testBillId }, authToken);

      expect(result.errors).toBeUndefined();
      expect(result.data?.finalizeBill.status).toBe("FINALIZED");
    });

    it("rejects modifications to finalized bill", async () => {
      const result = await executeGraphQL(yoga, `
        mutation AddItem($input: AddItemInput!) {
          addItem(input: $input) { id }
        }
      `, {
        input: {
          billId: testBillId,
          name: "Should Fail",
          unitPriceCents: 100,
          quantity: 1,
          shares: [{ participantId: testParticipantId, shareWeight: 1 }],
        },
      }, authToken);

      expect(result.errors).toBeDefined();
      expect(result.errors?.[0]?.extensions?.code).toBe("BILL_FINALIZED");
    });
  });

  describe("Authorization", () => {
    it("rejects unauthenticated bill creation", async () => {
      const result = await executeGraphQL(yoga, `
        mutation CreateBill($input: CreateBillInput!) {
          createBill(input: $input) { id }
        }
      `, {
        input: { title: "Unauthorized", currency: "USD" },
      });
      // No token passed — should fail
      expect(result.errors).toBeDefined();
      expect(result.errors?.[0]?.extensions?.code).toBe("UNAUTHENTICATED");
    });

    it("rejects unauthenticated bill query", async () => {
      const result = await executeGraphQL(yoga, `
        query Bill($id: ID!) {
          bill(id: $id) { id }
        }
      `, { id: testBillId });
      // No token — should fail
      expect(result.errors).toBeDefined();
      expect(result.errors?.[0]?.extensions?.code).toBe("UNAUTHENTICATED");
    });
  });
});
