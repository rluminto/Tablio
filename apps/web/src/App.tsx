import { Navigate, Outlet, createBrowserRouter, RouterProvider } from "react-router-dom";
import { Suspense, lazy, type ReactNode } from "react";
import CommandPalette from "./components/app/CommandPalette";
import { ToastProvider } from "./components/ui/Toast";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./lib/auth-context";
import { useAuth } from "./lib/auth-context";
import LoadingSkeleton from "./components/ui/LoadingSkeleton";
import AuthPage from "./pages/AuthPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import LandingPage from "./pages/LandingPage";
import NotFoundPage from "./pages/NotFoundPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const FriendsPage = lazy(() => import("./pages/FriendsPage"));
const GroupsPage = lazy(() => import("./pages/GroupsPage"));
const BillDetailPage = lazy(() => import("./pages/BillDetailPage"));
const BillSummaryPage = lazy(() => import("./pages/BillSummaryPage"));

/** Sends authenticated users straight to their dashboard; new visitors see the landing page. */
function RootRedirect() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <LoadingSkeleton fullPage message="Loading..." />;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return <LandingPage />;
}

function RouteFallback() {
  return <LoadingSkeleton fullPage message="Loading..." />;
}

function LazyPage({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>;
}

export const routes = [
  { path: "/", element: <RootRedirect /> },
  { path: "/auth", element: <AuthPage /> },
  { path: "/auth/forgot-password", element: <ForgotPasswordPage /> },
  { path: "/auth/reset-password", element: <ResetPasswordPage /> },
  { path: "/auth/verify-email", element: <VerifyEmailPage /> },
  {
    path: "/dashboard",
    element: (
      <ProtectedRoute>
        <LazyPage>
          <DashboardPage />
        </LazyPage>
      </ProtectedRoute>
    ),
  },
  {
    path: "/friends",
    element: (
      <ProtectedRoute>
        <LazyPage>
          <FriendsPage />
        </LazyPage>
      </ProtectedRoute>
    ),
  },
  {
    path: "/groups",
    element: (
      <ProtectedRoute>
        <LazyPage>
          <GroupsPage />
        </LazyPage>
      </ProtectedRoute>
    ),
  },
  {
    path: "/bill/:billId",
    element: (
      <ProtectedRoute>
        <LazyPage>
          <BillDetailPage />
        </LazyPage>
      </ProtectedRoute>
    ),
  },
  {
    path: "/bill/:billId/summary",
    element: (
      <ProtectedRoute>
        <LazyPage>
          <BillSummaryPage />
        </LazyPage>
      </ProtectedRoute>
    ),
  },
  { path: "*", element: <NotFoundPage /> },
];

export function AppProviders({ children }: { children?: ReactNode }) {
  return (
    <AuthProvider>
      <ToastProvider>
        {children || <Outlet />}
        <CommandPalette />
      </ToastProvider>
    </AuthProvider>
  );
}

let browserRouter: ReturnType<typeof createBrowserRouter> | null = null;

export default function App() {
  if (!browserRouter) {
    browserRouter = createBrowserRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ]);
  }
  return <RouterProvider router={browserRouter} />;
}
