export type GroupMember = {
  id: string;
  role: string;
  displayName?: string | null;
  user: { id: string; name?: string | null };
};

export type GroupBill = {
  id: string;
  title: string;
  status: "DRAFT" | "OPEN" | "FINALIZED";
  currency: string;
  totalCents: number;
};

export type Group = {
  id: string;
  name: string;
  ownerId: string;
  memberCount: number;
  billCount: number;
  members: GroupMember[];
  bills: GroupBill[];
};
