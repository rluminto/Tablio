import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth-context";
import { useAppCapabilities } from "../lib/useAppCapabilities";
import LoadingSkeleton from "./ui/LoadingSkeleton";

/**
 * Wraps routes that require authentication.
 * Redirects to /auth if not logged in, preserving the intended destination.
 */
export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading, user } = useAuth();
  const pendingEmail = Boolean(user && !user.emailVerified);
  const { capabilities, loading: checkingCapabilities } = useAppCapabilities(!pendingEmail);
  const location = useLocation();

  if (loading || (pendingEmail && checkingCapabilities)) {
    return <LoadingSkeleton fullPage message="Checking session..." />;
  }

  if (!isAuthenticated || (pendingEmail && capabilities?.stagingMode)) {
    return <Navigate to="/auth" state={{ from: location.pathname + location.search + location.hash }} replace />;
  }

  return <>{children}</>;
}
