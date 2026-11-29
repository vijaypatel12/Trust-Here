import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath } from '../utils/roles';

function AuthSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-navy-700" />
        <p className="text-sm font-medium text-gray-500">Loading session…</p>
      </div>
    </div>
  );
}

/**
 * Protects authenticated routes and optionally restricts access by user role.
 */
export function ProtectedRoute({ allowedRoles }) {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <AuthSpinner />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return <Outlet />;
}

/**
 * Restricts auth pages (login/register) to unauthenticated users.
 * Redirects authenticated users to their role dashboard.
 */
export function GuestRoute() {
  const { isAuthenticated, user, loading } = useAuth();

  if (loading) return <AuthSpinner />;

  if (isAuthenticated && user) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return <Outlet />;
}
