import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../auth";

// wraps pages that need someone logged in. guests get sent to /login,
// and the login page brings them back here afterwards (it reads state.from).
export default function RequireLogin() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}
