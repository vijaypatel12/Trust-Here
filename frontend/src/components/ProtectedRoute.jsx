import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath } from '../utils/roles';

/**
 * Full-screen placeholder shown while the stored session is being restored.
 */
function AuthSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div role="status" className="flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-navy-700" aria-hidden="true" />
        <p className="text-sm font-medium text-gray-500">Loading session…</p>
      </div>
    </div>
  );
}

/**
 * Route guard for authenticated areas. Unauthenticated visitors are sent to
 * the login page (remembering where they came from); users whose role is not
 * allowed are sent to their own role home.
 *
 * @param {object} props
 * @param {string[]} [props.allowedRoles] - Roles permitted to view the nested
 *   routes; any authenticated user is allowed when omitted.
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
 * Route guard for auth pages (login/register): signed-in users are redirected
 * to their role home instead of seeing the nested routes.
 */
export function GuestRoute() {
  const { isAuthenticated, user, loading } = useAuth();

  if (loading) return <AuthSpinner />;

  if (isAuthenticated && user) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return <Outlet />;
}
