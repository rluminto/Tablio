import { ArrowRightIcon as ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { CheckCircleIcon as CheckCircle2 } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { CurrencyDollarIcon as DollarSign } from "@phosphor-icons/react/dist/csr/CurrencyDollar";
import { UsersIcon as Users } from "@phosphor-icons/react/dist/csr/Users";
import { Bill } from "../../types/bill";

interface BillProgressProps {
  bill: Bill;
}

export default function BillProgress({ bill }: BillProgressProps) {
  const steps = [
    {
      id: "participants",
      label: "Add people",
      done: bill.participants.length >= 2,
      count: bill.participants.length,
      icon: Users,
    },
    {
      id: "items",
      label: "Add items",
      done: bill.items.length > 0,
      count: bill.items.length,
      icon: DollarSign,
    },
    {
      id: "settlement",
      label: "Review split",
      done: bill.settlements.length > 0 || bill.status === "FINALIZED",
      icon: ArrowRight,
    },
    {
      id: "finalize",
      label: "Finalize",
      done: bill.status === "FINALIZED",
      icon: CheckCircle2,
    },
  ];

  const currentStepIndex = steps.findIndex((s) => !s.done);
  const progress = currentStepIndex === -1 ? 100 : Math.round((currentStepIndex / steps.length) * 100);

  return (
    <div className="bill-progress">
      <div
        className="progress-bar"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Bill progress: ${progress}%`}
      >
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>
      <div className="progress-steps">
        {steps.map((step, i) => {
          const Icon = step.icon;
          const isCurrent = i === currentStepIndex;
          
          return (
            <div
              key={step.id}
              className={`progress-step ${step.done ? "done" : ""} ${isCurrent ? "current" : ""}`}
            >
              <div className="step-icon">
                {step.done ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <Icon size={16} />
                )}
              </div>
              <span className="step-label">{step.label}</span>
              {"count" in step && step.count !== undefined && (
                <span className="step-count">{step.count}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
