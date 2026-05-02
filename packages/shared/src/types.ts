export type MoneyCents = number;

export type RoundingStrategy = "cent" | "nickel" | "dollar";

export type AdjustmentType = "TAX" | "TIP" | "DISCOUNT";
export type AdjustmentAllocation = "EVEN" | "SUBTOTAL" | "CUSTOM";

export interface ParticipantWeight {
  participantId: string;
  weight: number;
}

export interface Item {
  id: string;
  unitPriceCents: MoneyCents;
  quantity?: number;
}

export interface ItemShare {
  itemId: string;
  participantId: string;
  shareWeight: number;
}

export interface Adjustment {
  type: AdjustmentType;
  amountCents: MoneyCents;
  allocation: AdjustmentAllocation;
  customShares?: ParticipantWeight[];
}

export interface SettlementOptions {
  preferReceiverId?: string;
  capPerTransferCents?: MoneyCents;
}

export interface SettlementTransfer {
  fromParticipantId: string;
  toParticipantId: string;
  amountCents: MoneyCents;
}
