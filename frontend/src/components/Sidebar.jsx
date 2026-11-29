import { NavLink, useNavigate } from 'react-router-dom';
import { ShieldCheck, LogOut, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleNavItems, getRoleLabel } from '../utils/roles';

export default function Sidebar({ open, onClose }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const navItems = getRoleNavItems(user?.role);

  const handleLogout = async () => {
    await logout();
    onClose?.();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar panel */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-40 flex w-64 flex-col gradient-navy text-white
          transition-transform duration-300 ease-in-out
          lg:static lg:translate-x-0
          ${open ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        {/* Logo area */}
        <div className="flex h-16 items-center justify-between px-6">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
              <ShieldCheck className="h-5 w-5 text-accent-400" />
            </div>
            <span className="text-lg font-bold tracking-tight">
              Offer<span className="text-accent-400">Trust</span>
            </span>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-white/60 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Role indicator */}
        {user && (
          <div className="mx-4 mt-1 mb-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-white/40">
              Portal
            </p>
            <p className="text-sm font-semibold text-accent-300">
              {getRoleLabel(user.role)}
            </p>
          </div>
        )}

        {/* Navigation */}
        <nav className="mt-2 flex-1 space-y-1 overflow-y-auto px-3">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-white/60 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="space-y-1 border-t border-white/10 p-3">
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/70 transition-colors hover:bg-danger-500/20 hover:text-white"
          >
            <LogOut className="h-5 w-5" />
            Logout
          </button>
        </div>
      </aside>
    </>
  );
}
