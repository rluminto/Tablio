export type GroupMember = {
  id: string;
  role: string;
  displayName?: string | null;
  user: { id: string; name?: string | null };
};

export type GroupBill = {
  id: string;
  title: string;
  status: string;
  currency: string;
  createdAt: string;
  participants: { id: string; displayName: string }[];
};

export type Group = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  members: GroupMember[];
  bills: GroupBill[];
};
