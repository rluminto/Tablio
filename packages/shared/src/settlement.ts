import { MoneyCents, SettlementOptions, SettlementTransfer } from "./types.js";

export type Balances = Record<string, MoneyCents>;

interface LedgerEntry {
  id: string;
  amount: MoneyCents;
}

export function optimizeSettlements(
  balances: Balances,
  options: SettlementOptions = {},
): SettlementTransfer[] {
  const debtors: LedgerEntry[] = [];
  const creditors: LedgerEntry[] = [];

  Object.entries(balances).forEach(([id, amount]) => {
    if (amount < -0.5) debtors.push({ id, amount });
    else if (amount > 0.5) creditors.push({ id, amount });
  });

  const compareIds = (a: LedgerEntry, b: LedgerEntry) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  creditors.sort((a, b) => (
    options.preferReceiverId === a.id ? -1 :
    options.preferReceiverId === b.id ? 1 :
    b.amount - a.amount || compareIds(a, b)
  ));
  debtors.sort((a, b) => a.amount - b.amount || compareIds(a, b));

  const transfers: SettlementTransfer[] = [];

  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const maxTransfer = options.capPerTransferCents
      ? Math.min(-debtor.amount, creditor.amount, options.capPerTransferCents)
      : Math.min(-debtor.amount, creditor.amount);
    const amount = Math.max(0, Math.round(maxTransfer));
    if (amount === 0) break;

    transfers.push({ fromParticipantId: debtor.id, toParticipantId: creditor.id, amountCents: amount });

    debtor.amount += amount;
    creditor.amount -= amount;

    if (Math.abs(debtor.amount) <= 0.5) i += 1;
    if (Math.abs(creditor.amount) <= 0.5) j += 1;
  }

  return transfers;
}
