import Badge from "./Badge";

const statuses = {
  DRAFT: { label: "Draft", tone: "warning" },
  OPEN: { label: "Active", tone: "neutral" },
  FINALIZED: { label: "Settled", tone: "success" },
} as const;

export default function BillStatus({ status }: { status: keyof typeof statuses }) {
  const { label, tone } = statuses[status];
  return <Badge tone={tone} className="bill-status">{label}</Badge>;
}
