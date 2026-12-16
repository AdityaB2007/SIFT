import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/useAuth";

export const ProtectedRoute = () => {
  const { user, isLoading } = useAuth();

  // waits to finish checking /users/me when a token exists inside localStorage
  // this prevents accidentally redirecting to main home page on refresh
  if (isLoading) {
    return (
      <div className="auth-loading" role="status" aria-live="polite">
        <div className="auth-loading-card">
          <span className="sift-spinner" aria-hidden="true" />
          <span>Verifying your session...</span>
        </div>
      </div>
    );
  }

  // redirect unauthenticated visitors to the main home page using replace
  // this ensures that the Back button doesn't get stuck in a redirect loop
  if (!user) {
    return <Navigate to="/mainhome" replace />;
  }

  // renders any child route (e.g. /settings, /workspace, etc.) that matches inside App.tsx
  return <Outlet />;
};