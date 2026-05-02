import { createPubSub } from "graphql-yoga";

export type BillUpdatedPayload = {
  billId: string;
  action: "ITEM_ADDED" | "ITEM_UPDATED" | "ITEM_DELETED" | "ADJUSTMENT_CHANGED" | "PARTICIPANT_JOINED" | "PARTICIPANT_REMOVED" | "PARTICIPANT_CONFIRMED" | "SETTLEMENT_COMPUTED" | "PAYER_CHANGED" | "BILL_FINALIZED" | "BILL_PUBLISHED" | "BILL_UPDATED" | "BILL_DELETED";
  actorId?: string;
};

export type PresencePayload = {
  billId: string;
  participantId: string;
  displayName: string;
  isActive: boolean;
  lastSeen: string;
};

export type PubSubChannels = {
  billUpdated: [BillUpdatedPayload];
  presenceUpdated: [PresencePayload];
};

export const pubsub = createPubSub<PubSubChannels>();

export function publishBillUpdate(billId: string, action: BillUpdatedPayload["action"], actorId?: string) {
  pubsub.publish("billUpdated", { billId, action, actorId });
}

export function publishPresence(billId: string, participantId: string, displayName: string, isActive: boolean) {
  pubsub.publish("presenceUpdated", {
    billId,
    participantId,
    displayName,
    isActive,
    lastSeen: new Date().toISOString(),
  });
}
