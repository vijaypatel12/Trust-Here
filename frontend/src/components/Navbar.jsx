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

/** Per-role destinations and copy used by the top bar. */
const ROLE_NAV_CONFIG = {
  [ROLES.CANDIDATE]: {
    settingsPath: '/candidate/settings',
    searchPath: '/candidate/offers',
    searchPlaceholder: 'Search offers, companies…',
  },
  [ROLES.HR]: {
    settingsPath: '/hr/settings',
    searchPath: '/hr/candidates',
    searchPlaceholder: 'Search candidates, colleges…',
  },
  [ROLES.COMPANY]: {
    settingsPath: '/company/settings',
    searchPath: '/company/offers',
    searchPlaceholder: 'Search issued offers, roles…',
  },
  [ROLES.ADMIN]: {
    settingsPath: '/admin/settings',
    searchPath: '/admin/companies',
    searchPlaceholder: 'Search companies, audit logs…',
  },
};

/** Used when the user has no (or an unknown) role; search then has no destination. */
const DEFAULT_NAV_CONFIG = {
  settingsPath: '/dashboard',
  searchPath: null,
  searchPlaceholder: 'Search offers, companies…',
};

const DEFAULT_DISPLAY_NAME = 'User';

const MENU = Object.freeze({ NOTIFICATIONS: 'notifications', PROFILE: 'profile' });

/**
 * Resolves the name shown for the signed-in user.
 *
 * @param {object|null} user - Authenticated user.
 * @returns {string} Personal name, company name for company accounts, or a generic fallback.
 */
function getDisplayName(user) {
  if (user?.name) return user.name;
  if (user?.role === ROLES.COMPANY && user.companyName) return user.companyName;
  return DEFAULT_DISPLAY_NAME;
}

/**
 * Affiliation line (college or company) inside the profile menu header.
 *
 * @param {object} props
 * @param {import('react').ComponentType<{className?: string}>} props.icon - Lucide icon component.
 * @param {string} props.children - Affiliation name.
 */
function ProfileAffiliation({ icon: Icon, children }) {
  return (
    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-navy-600">
      <Icon className="h-3 w-3" />
      {children}
    </p>
  );
}

/**
 * Dropdown panel listing the portal's notifications.
 *
 * @param {object} props
 * @param {Array<{id: string, title: string, message: string, time: string, read: boolean, link?: string}>} props.notifications
 *   - Notifications, newest first.
 * @param {number} props.unreadCount - Number of unread notifications.
 * @param {(() => void)|undefined} props.onMarkAllRead - Marks every notification read; hides the action when absent.
 * @param {(notification: object) => void} props.onSelect - Called when a notification is clicked.
 */
function NotificationsPanel({ notifications, unreadCount, onMarkAllRead, onSelect }) {
  return (
    <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-gray-200 bg-white shadow-elevated">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-navy-900">Notifications</span>
          {unreadCount > 0 && (
            <Badge color="accent" size="sm">{unreadCount} new</Badge>
          )}
        </div>
        {unreadCount > 0 && onMarkAllRead && (
          <button
            type="button"
            onClick={onMarkAllRead}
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
          notifications.map((notification) => (
            <button
              key={notification.id}
              type="button"
              onClick={() => onSelect(notification)}
              className={`w-full px-4 py-3 text-left transition-colors hover:bg-gray-50 ${
                notification.read ? '' : 'bg-navy-50/40'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-navy-900">{notification.title}</p>
                {!notification.read && (
                  <>
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-500" />
                    <span className="sr-only">Unread</span>
                  </>
                )}
              </div>
              <p className="mt-0.5 text-xs text-gray-500 line-clamp-2">{notification.message}</p>
              <p className="mt-1 text-[11px] text-gray-400">{notification.time}</p>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

/**
 * Dropdown panel with the user's identity and account actions.
 *
 * @param {object} props
 * @param {object|null} props.user - Authenticated user.
 * @param {string} props.displayName - Name shown in the header.
 * @param {() => void} props.onOpenSettings - Navigates to the role's settings page.
 * @param {() => void} props.onLogout - Signs the user out.
 */
function ProfilePanel({ user, displayName, onOpenSettings, onLogout }) {
  return (
    <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-gray-200 bg-white p-2 shadow-elevated">
      <div className="border-b border-gray-100 px-3 py-2.5">
        <p className="text-sm font-semibold text-navy-900">{displayName}</p>
        <p className="truncate text-xs text-gray-500">{user?.email || ''}</p>
        {user?.college && <ProfileAffiliation icon={ShieldCheck}>{user.college}</ProfileAffiliation>}
        {user?.company && <ProfileAffiliation icon={Building2}>{user.company}</ProfileAffiliation>}
        {user?.companyName && !user?.company && (
          <ProfileAffiliation icon={Building2}>{user.companyName}</ProfileAffiliation>
        )}
      </div>

      <div className="mt-1 space-y-0.5">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100"
        >
          <Settings className="h-4 w-4 text-gray-500" />
          Profile &amp; Settings
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-danger-600 transition-colors hover:bg-danger-50"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );
}

/**
 * Top bar of the authenticated app shell: mobile menu button, role-aware
 * search, notifications dropdown and profile menu. Only one dropdown is open
 * at a time; clicking outside or pressing Escape closes it.
 *
 * @param {object} props
 * @param {() => void} props.onMenuClick - Opens the mobile sidebar.
 */
export default function Navbar({ onMenuClick }) {
  const { user, logout } = useAuth();
  const candidateCtx = useOptionalCandidate();
  const hrCtx = useOptionalHR();
  const companyCtx = useOptionalCompany();
  const adminCtx = useOptionalAdmin();
  const portalCtx = candidateCtx || hrCtx || companyCtx || adminCtx;
  const navigate = useNavigate();

  const [navQuery, setNavQuery] = useState('');
  const [openMenu, setOpenMenu] = useState(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const notifications = portalCtx?.notifications || [];
  const unreadCount = portalCtx?.unreadCount || 0;
  const navConfig = ROLE_NAV_CONFIG[user?.role] || DEFAULT_NAV_CONFIG;
  const displayName = getDisplayName(user);
  const isNotificationsOpen = openMenu === MENU.NOTIFICATIONS;
  const isProfileOpen = openMenu === MENU.PROFILE;

  useEffect(() => {
    const handleClickOutside = (e) => {
      const insideNotifications = notifRef.current?.contains(e.target);
      const insideProfile = profileRef.current?.contains(e.target);
      if (!insideNotifications && !insideProfile) setOpenMenu(null);
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const toggleMenu = (menu) => setOpenMenu((current) => (current === menu ? null : menu));

  const handleLogout = async () => {
    setOpenMenu(null);
    await logout();
    navigate('/login', { replace: true });
  };

  const handleOpenSettings = () => {
    setOpenMenu(null);
    navigate(navConfig.settingsPath);
  };

  const handleNotificationSelect = (notification) => {
    portalCtx?.markNotificationRead(notification.id);
    setOpenMenu(null);
    if (notification.link) navigate(notification.link);
  };

  const handleNavSearch = (e) => {
    e.preventDefault();
    if (!navQuery.trim() || !navConfig.searchPath) return;
    navigate(navConfig.searchPath);
  };

  return (
    <header className="relative z-20 flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open menu"
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <form
          role="search"
          onSubmit={handleNavSearch}
          className="hidden sm:flex items-center gap-2 rounded-xl bg-gray-100 px-3 py-2 text-sm text-gray-500 focus-within:ring-2 focus-within:ring-navy-200"
        >
          <Search className="h-4 w-4 shrink-0 text-gray-400" />
          <input
            type="text"
            value={navQuery}
            onChange={(e) => setNavQuery(e.target.value)}
            placeholder={navConfig.searchPlaceholder}
            aria-label="Search"
            className="w-56 bg-transparent outline-none placeholder:text-gray-400 text-gray-700"
          />
        </form>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => toggleMenu(MENU.NOTIFICATIONS)}
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            aria-expanded={isNotificationsOpen}
            className="relative rounded-xl p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-navy-700"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-danger-500 ring-2 ring-white" />
            )}
          </button>

          {isNotificationsOpen && (
            <NotificationsPanel
              notifications={notifications}
              unreadCount={unreadCount}
              onMarkAllRead={portalCtx?.markAllNotificationsRead}
              onSelect={handleNotificationSelect}
            />
          )}
        </div>

        <div className="hidden sm:block h-6 w-px bg-gray-200" />

        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => toggleMenu(MENU.PROFILE)}
            aria-expanded={isProfileOpen}
            className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm transition-colors hover:bg-gray-100"
          >
            <span className="sr-only">Account menu</span>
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

          {isProfileOpen && (
            <ProfilePanel
              user={user}
              displayName={displayName}
              onOpenSettings={handleOpenSettings}
              onLogout={handleLogout}
            />
          )}
        </div>
      </div>
    </header>
  );
}
