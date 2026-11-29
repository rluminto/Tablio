import Skeleton from "./Skeleton";

interface LoadingSkeletonProps {
  message?: string;
  fullPage?: boolean;
}

export default function LoadingSkeleton({
  message = "Loading...",
  fullPage = false,
}: LoadingSkeletonProps) {
  return (
    <div className={fullPage ? "loading-fullpage" : undefined}>
      <div className="route-loading" role="status" aria-live="polite">
        <span className="sr-only">{message}</span>
        <Skeleton className="loading-skeleton-title" />
        <Skeleton />
        <Skeleton />
      </div>
    </div>
  );
}
