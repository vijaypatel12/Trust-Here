/**
 * @fileoverview Role definitions, labels, home routes, and navigation items
 * for the OfferTrust frontend application.
 */

import {
  LayoutDashboard,
  FileCheck2,
  ShieldCheck,
  Settings,
  Upload,
  AlertTriangle,
  Building2,
  Users,
  UserCheck,
  Ban,
  LockKeyhole,
  History,
} from 'lucide-react';

/**
 * Supported user roles in the application.
 * @readonly
 * @enum {string}
 */
export const ROLES = Object.freeze({
  CANDIDATE: 'candidate',
  HR: 'hr',
  COMPANY: 'company',
  ADMIN: 'admin',
});

/**
 * Human-readable display labels keyed by role identifier.
 * @readonly
 * @type {Readonly<Record<string, string>>}
 */
export const ROLE_LABELS = Object.freeze({
  [ROLES.CANDIDATE]: 'Candidate',
  [ROLES.HR]: 'HR Professional',
  [ROLES.COMPANY]: 'Company',
  [ROLES.ADMIN]: 'Admin',
});

/**
 * Default landing route paths keyed by role identifier.
 * @readonly
 * @type {Readonly<Record<string, string>>}
 */
export const ROLE_HOME_PATHS = Object.freeze({
  [ROLES.CANDIDATE]: '/candidate/dashboard',
  [ROLES.HR]: '/hr/dashboard',
  [ROLES.COMPANY]: '/company/dashboard',
  [ROLES.ADMIN]: '/admin/dashboard',
});

const DEFAULT_HOME_PATH = ROLE_HOME_PATHS[ROLES.CANDIDATE];
const DEFAULT_ROLE_LABEL = 'User';

/**
 * Freezes an array of navigation item objects and each item within it.
 *
 * @param {Array<{to: string, label: string, icon: import('react').ComponentType}>} items - Navigation items to freeze.
 * @returns {ReadonlyArray<Readonly<{to: string, label: string, icon: import('react').ComponentType}>>} Frozen navigation items list.
 */
function freezeNavItems(items) {
  return Object.freeze(items.map((item) => Object.freeze(item)));
}

const ROLE_NAV_ITEMS = Object.freeze({
  candidate: freezeNavItems([
    { to: '/candidate/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/candidate/offers', label: 'My Offers', icon: FileCheck2 },
    { to: '/candidate/upload', label: 'Upload Offer', icon: Upload },
    { to: '/candidate/history', label: 'Verification History', icon: History },
    { to: '/candidate/consent', label: 'Compensation Consent', icon: LockKeyhole },
    { to: '/candidate/report-fraud', label: 'Report Fraud', icon: AlertTriangle },
    { to: '/candidate/settings', label: 'Settings', icon: Settings },
  ]),
  hr: freezeNavItems([
    { to: '/hr/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/hr/candidates', label: 'Search Candidates', icon: Users },
    { to: '/hr/verification', label: 'Offer Verification', icon: ShieldCheck },
    { to: '/hr/consent-requests', label: 'Consent Requests', icon: LockKeyhole },
    { to: '/hr/history', label: 'Verification History', icon: History },
    { to: '/hr/fraud-reports', label: 'Fraud Reports', icon: AlertTriangle },
    { to: '/hr/settings', label: 'Settings', icon: Settings },
  ]),
  company: freezeNavItems([
    { to: '/company/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/company/profile', label: 'Company Profile', icon: Building2 },
    { to: '/company/issue-offer', label: 'Issue Offer', icon: Upload },
    { to: '/company/offers', label: 'Manage Offers', icon: FileCheck2 },
    { to: '/company/verify', label: 'Verify Offers', icon: ShieldCheck },
    { to: '/company/history', label: 'Verification History', icon: History },
    { to: '/company/settings', label: 'Settings', icon: Settings },
  ]),
  admin: freezeNavItems([
    { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/admin/candidates', label: 'Manage Candidates', icon: Users },
    { to: '/admin/hr', label: 'Manage HR', icon: UserCheck },
    { to: '/admin/companies', label: 'Manage Companies', icon: Building2 },
    { to: '/admin/verification-requests', label: 'Verification Requests', icon: ShieldCheck },
    { to: '/admin/fraud-reports', label: 'Fraud Reports', icon: AlertTriangle },
    { to: '/admin/blacklist', label: 'Blacklist Management', icon: Ban },
    { to: '/admin/audit-logs', label: 'Audit Logs', icon: History },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ]),
});

/**
 * Returns the home dashboard path for the given role.
 *
 * @param {string} role - The user role identifier.
 * @returns {string} The home route path for the role, or the default home path if unknown.
 */
export function getRoleHomePath(role) {
  return ROLE_HOME_PATHS[role] || DEFAULT_HOME_PATH;
}

/**
 * Returns the human-readable display label for the given role.
 *
 * @param {string} role - The user role identifier.
 * @returns {string} The formatted role label, or the default label if unknown.
 */
export function getRoleLabel(role) {
  return ROLE_LABELS[role] || DEFAULT_ROLE_LABEL;
}

/**
 * Returns a shallow copy of the navigation items configured for the given role.
 *
 * @param {string} role - The user role identifier.
 * @returns {Array<{to: string, label: string, icon: import('react').ComponentType}>} Shallow copies of the role's navigation items.
 */
export function getRoleNavItems(role) {
  const items = ROLE_NAV_ITEMS[role] || ROLE_NAV_ITEMS.candidate;
  return items.map((item) => ({ ...item }));
}
