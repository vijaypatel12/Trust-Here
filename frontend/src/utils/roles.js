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

export const ROLES = {
  CANDIDATE: 'candidate',
  HR: 'hr',
  COMPANY: 'company',
  ADMIN: 'admin',
};

export const ROLE_LABELS = {
  candidate: 'Candidate',
  hr: 'HR Professional',
  company: 'Company',
  admin: 'Admin',
};

export const ROLE_HOME_PATHS = {
  candidate: '/candidate/dashboard',
  hr: '/hr/dashboard',
  company: '/company/dashboard',
  admin: '/admin/dashboard',
};

export function getRoleHomePath(role) {
  return ROLE_HOME_PATHS[role] || '/candidate/dashboard';
}

export function getRoleLabel(role) {
  return ROLE_LABELS[role] || 'User';
}

const ROLE_NAV_ITEMS = {
  candidate: [
    { to: '/candidate/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/candidate/offers', label: 'My Offers', icon: FileCheck2 },
    { to: '/candidate/upload', label: 'Upload Offer', icon: Upload },
    { to: '/candidate/history', label: 'Verification History', icon: History },
    { to: '/candidate/consent', label: 'Compensation Consent', icon: LockKeyhole },
    { to: '/candidate/report-fraud', label: 'Report Fraud', icon: AlertTriangle },
    { to: '/candidate/settings', label: 'Settings', icon: Settings },
  ],
  hr: [
    { to: '/hr/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/hr/candidates', label: 'Search Candidates', icon: Users },
    { to: '/hr/verification', label: 'Offer Verification', icon: ShieldCheck },
    { to: '/hr/consent-requests', label: 'Consent Requests', icon: LockKeyhole },
    { to: '/hr/history', label: 'Verification History', icon: History },
    { to: '/hr/fraud-reports', label: 'Fraud Reports', icon: AlertTriangle },
    { to: '/hr/settings', label: 'Settings', icon: Settings },
  ],
  company: [
    { to: '/company/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/company/profile', label: 'Company Profile', icon: Building2 },
    { to: '/company/issue-offer', label: 'Issue Offer', icon: Upload },
    { to: '/company/offers', label: 'Manage Offers', icon: FileCheck2 },
    { to: '/company/verify', label: 'Verify Offers', icon: ShieldCheck },
    { to: '/company/history', label: 'Verification History', icon: History },
    { to: '/company/settings', label: 'Settings', icon: Settings },
  ],
  admin: [
    { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/admin/candidates', label: 'Manage Candidates', icon: Users },
    { to: '/admin/hr', label: 'Manage HR', icon: UserCheck },
    { to: '/admin/companies', label: 'Manage Companies', icon: Building2 },
    { to: '/admin/verification-requests', label: 'Verification Requests', icon: ShieldCheck },
    { to: '/admin/fraud-reports', label: 'Fraud Reports', icon: AlertTriangle },
    { to: '/admin/blacklist', label: 'Blacklist Management', icon: Ban },
    { to: '/admin/audit-logs', label: 'Audit Logs', icon: History },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ],
};

export function getRoleNavItems(role) {
  return ROLE_NAV_ITEMS[role] || ROLE_NAV_ITEMS.candidate;
}
