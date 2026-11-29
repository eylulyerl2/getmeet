import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/auth-context";

// Wraps pages that need a logged-in user.
// If "role" is given (for example "admin"), the user must also have that role.
function ProtectedRoute({ role }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Still checking the saved token with the server
  if (loading) {
    return <p style={{ padding: 24 }}>Loading...</p>;
  }

  // Not logged in: go to login and remember which page was requested
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Logged in but without the needed role: back to the dashboard
  if (role && user.role !== role) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;