import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { ReactNode } from "react";
import { cn } from "../../lib/cn";

interface MetricCardProps {
  label: string;
  value: ReactNode;
  icon?: PhosphorIcon;
  tone?: "neutral" | "accent" | "success" | "warning" | "info";
  detail?: ReactNode;
}

export default function MetricCard({ label, value, icon: Icon, tone = "neutral", detail }: MetricCardProps) {
  return (
    <div className={cn("metric-card", `metric-card-${tone}`)}>
      <div className="metric-card-top">
        <span>{label}</span>
        {Icon && <Icon size={16} aria-hidden="true" />}
      </div>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
