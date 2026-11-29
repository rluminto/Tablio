import type { Adjustment, BillRounding } from "@tablio/shared";

export type Bill = {
  id: string;
  title: string;
  status: "DRAFT" | "OPEN" | "FINALIZED";
  currency: string;
  roundingStrategy: BillRounding;
  createdBy?: string | null;
  updatedAt: string;
  participants: Array<{ id: string; displayName: string; userId?: string | null; confirmedAt?: string | null }>;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    unitPriceCents: number;
    shares: Array<{ id: string; participantId: string; shareWeight: number; participant?: { id: string; displayName: string } }>;
  }>;
  adjustments: Array<Adjustment & { id: string }>;
  settlements: Array<{
    id: string;
    fromParticipantId: string;
    toParticipantId: string;
    amountCents: number;
    from?: { id: string; displayName: string };
    to?: { id: string; displayName: string };
  }>;
  payerParticipantId?: string | null;
};
