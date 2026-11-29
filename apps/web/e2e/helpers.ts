import type { Page } from "@playwright/test";

export const mockUser = {
  id: "user-1",
  email: "alex@example.com",
  name: "Alex",
  emailVerified: true,
  isDemo: false,
  __typename: "User",
};

export const mockBill = {
  id: "bill-1",
  title: "Team Dinner",
  status: "OPEN",
  currency: "USD",
  roundingStrategy: "CENT",
  updatedAt: "2026-08-25T12:00:00.000Z",
  payerParticipantId: "participant-1",
  createdBy: "user-1",
  participants: [
    {
      id: "participant-1",
      billId: "bill-1",
      displayName: "Alex",
      userId: "user-1",
      confirmedAt: null,
      __typename: "BillParticipant",
    },
    {
      id: "participant-2",
      billId: "bill-1",
      displayName: "Jordan",
      userId: "user-2",
      confirmedAt: "2026-08-25T12:05:00.000Z",
      __typename: "BillParticipant",
    },
  ],
  items: [
    {
      id: "item-1",
      billId: "bill-1",
      name: "Pizza",
      quantity: 1,
      unitPriceCents: 4200,
      shares: [
        {
          id: "share-1",
          itemId: "item-1",
          participantId: "participant-1",
          shareWeight: 1,
          participant: { id: "participant-1", displayName: "Alex", __typename: "BillParticipant" },
          __typename: "ItemShare",
        },
        {
          id: "share-2",
          itemId: "item-1",
          participantId: "participant-2",
          shareWeight: 1,
          participant: { id: "participant-2", displayName: "Jordan", __typename: "BillParticipant" },
          __typename: "ItemShare",
        },
      ],
      __typename: "Item",
    },
  ],
  adjustments: [
    {
      id: "adjustment-1",
      billId: "bill-1",
      type: "TIP",
      amountCents: 840,
      allocation: "SUBTOTAL",
      __typename: "Adjustment",
    },
  ],
  settlements: [
    {
      id: "settlement-1",
      billId: "bill-1",
      fromParticipantId: "participant-2",
      toParticipantId: "participant-1",
      amountCents: 2520,
      from: { id: "participant-2", displayName: "Jordan", __typename: "BillParticipant" },
      to: { id: "participant-1", displayName: "Alex", __typename: "BillParticipant" },
      __typename: "Settlement",
    },
  ],
  __typename: "Bill",
};

type GraphQLRequest = {
  operationName?: string;
  query?: string;
};

export async function mockAuthenticatedGraphQL(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem("tablio.token", "test-token");
  });

  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON() as GraphQLRequest;
    const operationName = body.operationName ?? "";
    const query = body.query ?? "";

    const responseFor = (() => {
      if (operationName === "Me" || query.includes("query Me")) {
        return { data: { me: mockUser } };
      }

      if (operationName === "Bills" || query.includes("query Bills")) {
        return {
          data: {
            bills: [],
            groups: [],
            me: mockUser,
          },
        };
      }

      if (operationName === "Bill" || query.includes("query Bill")) {
        return { data: { bill: mockBill } };
      }
      if (operationName === "ReceiptReview") {
        return { data: { receiptReview: { mode: "DISABLED", latest: null } } };
      }

      if (operationName === "UpdatePresence" || query.includes("mutation UpdatePresence")) {
        return { data: { updatePresence: true } };
      }

      if (operationName === "ComputeSettlement" || query.includes("mutation ComputeSettlement")) {
        return { data: { computeSettlement: mockBill.settlements } };
      }

      if (operationName === "ConfirmParticipant" || query.includes("mutation ConfirmParticipant")) {
        return {
          data: {
            confirmParticipant: { ...mockBill.participants[0], confirmedAt: new Date().toISOString() },
          },
        };
      }

      return {
        errors: [
          {
            message: `Unhandled mocked operation: ${operationName || "unknown"}`,
          },
        ],
      };
    })();

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(responseFor),
    });
  });
}

export async function mockDashboardGraphQL(page: Page) {
  await mockAuthenticatedGraphQL(page);
}

export async function mockPublicGraphQL(page: Page) {
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON() as GraphQLRequest;
    const operationName = body.operationName ?? "";
    const query = body.query ?? "";

    if (operationName === "AppCapabilities") {
      await route.fulfill({ json: { data: { appCapabilities: { accountEmailEnabled: true, stagingMode: false, demoEnabled: true } } } });
      return;
    }

    if (operationName === "Health" || query.includes("query Health")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: { health: { ok: true, now: new Date().toISOString(), __typename: "Health" } } }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ errors: [{ message: `Unhandled mocked operation: ${operationName || "unknown"}` }] }),
    });
  });
}
