import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Bell,
  Search,
  User,
  LogOut,
  Settings,
  ChevronDown,
  CheckCheck,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOptionalCandidate } from '../context/CandidateContext';
import { useOptionalHR } from '../context/HRContext';
import { useOptionalCompany } from '../context/CompanyContext';
import { useOptionalAdmin } from '../context/AdminContext';
import { getRoleLabel, ROLES } from '../utils/roles';
import Badge from './Badge';

export default function Navbar({ onMenuClick }) {
  const { user, logout } = useAuth();
  const candidateCtx = useOptionalCandidate();
  const hrCtx = useOptionalHR();
  const companyCtx = useOptionalCompany();
  const adminCtx = useOptionalAdmin();
  const portalCtx = candidateCtx || hrCtx || companyCtx || adminCtx;
  const navigate = useNavigate();

  const [navQuery, setNavQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const notifications = portalCtx?.notifications || [];
  const unreadCount = portalCtx?.unreadCount || 0;

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const settingsPath =
    user?.role === ROLES.CANDIDATE
      ? '/candidate/settings'
      : user?.role === ROLES.HR
        ? '/hr/settings'
        : user?.role === ROLES.COMPANY
          ? '/company/settings'
          : user?.role === ROLES.ADMIN
            ? '/admin/settings'
            : '/dashboard';

  const displayName =
    user?.name || (user?.role === ROLES.COMPANY ? user?.companyName : 'User') || 'User';

  const searchPlaceholder =
    user?.role === ROLES.HR
      ? 'Search candidates, colleges…'
      : user?.role === ROLES.COMPANY
        ? 'Search issued offers, roles…'
        : user?.role === ROLES.ADMIN
          ? 'Search companies, audit logs…'
          : 'Search offers, companies…';

  const handleNavSearch = (e) => {
    e.preventDefault();
    const query = navQuery.trim();
    if (!query) return;
    if (user?.role === ROLES.CANDIDATE) {
      navigate('/candidate/offers');
    } else if (user?.role === ROLES.HR) {
      navigate('/hr/candidates');
    } else if (user?.role === ROLES.COMPANY) {
      navigate('/company/offers');
    } else if (user?.role === ROLES.ADMIN) {
      navigate('/admin/companies');
    }
  };

  return (
    <header className="relative z-20 flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 sm:px-6 lg:px-8">
      {/* Left side */}
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          aria-label="Open menu"
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Search */}
        <form
          onSubmit={handleNavSearch}
          className="hidden sm:flex items-center gap-2 rounded-xl bg-gray-100 px-3 py-2 text-sm text-gray-500 focus-within:ring-2 focus-within:ring-navy-200"
        >
          <Search className="h-4 w-4 shrink-0 text-gray-400" />
          <input
            type="text"
            value={navQuery}
            onChange={(e) => setNavQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-56 bg-transparent outline-none placeholder:text-gray-400 text-gray-700"
          />
        </form>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Notifications dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative rounded-xl p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-navy-700"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-danger-500 ring-2 ring-white" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-gray-200 bg-white shadow-elevated">
              <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-navy-900">Notifications</span>
                  {unreadCount > 0 && (
                    <Badge color="accent" size="sm">{unreadCount} new</Badge>
                  )}
                </div>
                {unreadCount > 0 && portalCtx?.markAllNotificationsRead && (
                  <button
                    type="button"
                    onClick={portalCtx.markAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-xs font-medium text-navy-600 hover:text-navy-800"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 divide-y divide-gray-100 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-gray-400">
                    No notifications yet.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        portalCtx?.markNotificationRead(n.id);
                        setNotifOpen(false);
                        if (n.link) navigate(n.link);
                      }}
                      className={`w-full px-4 py-3 text-left transition-colors hover:bg-gray-50 ${
                        !n.read ? 'bg-navy-50/40' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-navy-900">{n.title}</p>
                        {!n.read && (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-500" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-gray-500 line-clamp-2">{n.message}</p>
                      <p className="mt-1 text-[11px] text-gray-400">{n.time}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="hidden sm:block h-6 w-px bg-gray-200" />

        {/* Profile menu dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm transition-colors hover:bg-gray-100"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-100 text-navy-700">
              <User className="h-4 w-4" />
            </div>
            <div className="hidden md:flex items-center gap-2 text-left">
              <span className="font-medium text-gray-800">{displayName}</span>
              {user?.role && (
                <Badge color="navy" size="sm">
                  {getRoleLabel(user.role)}
                </Badge>
              )}
            </div>
            <ChevronDown className="hidden md:block h-4 w-4 text-gray-400" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-gray-200 bg-white p-2 shadow-elevated">
              <div className="border-b border-gray-100 px-3 py-2.5">
                <p className="text-sm font-semibold text-navy-900">{displayName}</p>
                <p className="truncate text-xs text-gray-500">{user?.email || ''}</p>
                {user?.college && (
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-navy-600">
                    <ShieldCheck className="h-3 w-3" />
                    {user.college}
                  </p>
                )}
                {user?.company && (
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-navy-600">
                    <Building2 className="h-3 w-3" />
                    {user.company}
                  </p>
                )}
                {user?.companyName && !user?.company && (
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-navy-600">
                    <Building2 className="h-3 w-3" />
                    {user.companyName}
                  </p>
                )}
              </div>

              <div className="mt-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate(settingsPath);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100"
                >
                  <Settings className="h-4 w-4 text-gray-500" />
                  Profile &amp; Settings
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-danger-600 transition-colors hover:bg-danger-50"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
