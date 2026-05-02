import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth-context";
import LoadingSpinner from "./ui/LoadingSpinner";

/**
 * Wraps routes that require authentication.
 * Redirects to /auth if not logged in, preserving the intended destination.
 */
export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner fullPage message="Checking session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
