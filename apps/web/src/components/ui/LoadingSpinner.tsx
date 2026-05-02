import { Loader2 } from "lucide-react";

interface LoadingSpinnerProps {
  size?: number;
  message?: string;
  fullPage?: boolean;
}

export default function LoadingSpinner({
  size = 24,
  message = "Loading...",
  fullPage = false,
}: LoadingSpinnerProps) {
  const content = (
    <div className="loading-spinner" role="status" aria-live="polite">
      <Loader2 size={size} className="spin" aria-hidden="true" />
      {message && <span className="loading-message">{message}</span>}
    </div>
  );

  if (fullPage) {
    return <div className="loading-fullpage">{content}</div>;
  }

  return content;
}
