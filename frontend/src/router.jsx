import { Routes, Route, Navigate } from 'react-router-dom';
import PublicLayout from './layouts/PublicLayout';
import AuthLayout from './layouts/AuthLayout';
import MainLayout from './layouts/MainLayout';
import { ProtectedRoute, GuestRoute } from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import { CandidateProvider } from './context/CandidateProvider';
import { HRProvider } from './context/HRProvider';
import { CompanyProvider } from './context/CompanyProvider';
import { AdminProvider } from './context/AdminProvider';
import { getRoleHomePath, ROLES } from './utils/roles';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import CandidateOverview from './pages/candidate/CandidateOverview';
import MyOffers from './pages/candidate/MyOffers';
import UploadOffer from './pages/candidate/UploadOffer';
import VerificationHistory from './pages/candidate/VerificationHistory';
import CompensationConsent from './pages/candidate/CompensationConsent';
import ReportFraud from './pages/candidate/ReportFraud';
import CandidateSettings from './pages/candidate/CandidateSettings';
import HROverview from './pages/hr/HROverview';
import SearchCandidates from './pages/hr/SearchCandidates';
import OfferVerification from './pages/hr/OfferVerification';
import HRConsentRequests from './pages/hr/HRConsentRequests';
import HRVerificationHistory from './pages/hr/HRVerificationHistory';
import HRFraudReports from './pages/hr/HRFraudReports';
import HRSettings from './pages/hr/HRSettings';
import CompanyOverview from './pages/company/CompanyOverview';
import CompanyProfile from './pages/company/CompanyProfile';
import IssueOffer from './pages/company/IssueOffer';
import ManageOffers from './pages/company/ManageOffers';
import VerifyOffers from './pages/company/VerifyOffers';
import CompanyVerificationHistory from './pages/company/CompanyVerificationHistory';
import CompanySettings from './pages/company/CompanySettings';
import AdminOverview from './pages/admin/AdminOverview';
import ManageCandidates from './pages/admin/ManageCandidates';
import ManageHR from './pages/admin/ManageHR';
import ManageCompanies from './pages/admin/ManageCompanies';
import VerificationRequests from './pages/admin/VerificationRequests';
import AdminFraudReports from './pages/admin/AdminFraudReports';
import BlacklistManagement from './pages/admin/BlacklistManagement';
import AuditLogs from './pages/admin/AuditLogs';
import AdminSettings from './pages/admin/AdminSettings';

/**
 * Sends a signed-in user from the generic `/dashboard` URL to their role's home.
 * @returns {import('react').JSX.Element} Redirect to the role-specific dashboard.
 */
function RoleRedirect() {
  const { user } = useAuth();
  return <Navigate to={getRoleHomePath(user?.role)} replace />;
}

/**
 * Application route table: public pages, guest-only auth pages, and one
 * role-guarded portal per role, each wrapped in its own data provider.
 * Unknown paths inside a portal fall back to that portal's dashboard.
 * @returns {import('react').JSX.Element} The route tree.
 */
export default function AppRouter() {
  return (
    <Routes>
      {/* Public pages */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
      </Route>

      {/* Guest-only auth pages */}
      <Route element={<GuestRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
      </Route>

      {/* Protected app pages */}
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<RoleRedirect />} />

        {/* Candidate portal */}
        <Route element={<ProtectedRoute allowedRoles={[ROLES.CANDIDATE]} />}>
          <Route
            element={
              <CandidateProvider>
                <MainLayout />
              </CandidateProvider>
            }
          >
            <Route path="/candidate/dashboard" element={<CandidateOverview />} />
            <Route path="/candidate/offers" element={<MyOffers />} />
            <Route path="/candidate/upload" element={<UploadOffer />} />
            <Route path="/candidate/history" element={<VerificationHistory />} />
            <Route path="/candidate/consent" element={<CompensationConsent />} />
            <Route path="/candidate/report-fraud" element={<ReportFraud />} />
            <Route path="/candidate/settings" element={<CandidateSettings />} />
            <Route
              path="/candidate/*"
              element={<Navigate to="/candidate/dashboard" replace />}
            />
          </Route>
        </Route>

        {/* HR Professional portal */}
        <Route element={<ProtectedRoute allowedRoles={[ROLES.HR]} />}>
          <Route
            element={
              <HRProvider>
                <MainLayout />
              </HRProvider>
            }
          >
            <Route path="/hr/dashboard" element={<HROverview />} />
            <Route path="/hr/candidates" element={<SearchCandidates />} />
            <Route path="/hr/verification" element={<OfferVerification />} />
            <Route path="/hr/consent-requests" element={<HRConsentRequests />} />
            <Route path="/hr/history" element={<HRVerificationHistory />} />
            <Route path="/hr/fraud-reports" element={<HRFraudReports />} />
            <Route path="/hr/settings" element={<HRSettings />} />
            <Route
              path="/hr/*"
              element={<Navigate to="/hr/dashboard" replace />}
            />
          </Route>
        </Route>

        {/* Company portal */}
        <Route element={<ProtectedRoute allowedRoles={[ROLES.COMPANY]} />}>
          <Route
            element={
              <CompanyProvider>
                <MainLayout />
              </CompanyProvider>
            }
          >
            <Route path="/company/dashboard" element={<CompanyOverview />} />
            <Route path="/company/profile" element={<CompanyProfile />} />
            <Route path="/company/issue-offer" element={<IssueOffer />} />
            <Route path="/company/offers" element={<ManageOffers />} />
            <Route path="/company/verify" element={<VerifyOffers />} />
            <Route path="/company/history" element={<CompanyVerificationHistory />} />
            <Route path="/company/settings" element={<CompanySettings />} />
            <Route
              path="/company/*"
              element={<Navigate to="/company/dashboard" replace />}
            />
          </Route>
        </Route>

        {/* Admin portal */}
        <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMIN]} />}>
          <Route
            element={
              <AdminProvider>
                <MainLayout />
              </AdminProvider>
            }
          >
            <Route path="/admin/dashboard" element={<AdminOverview />} />
            <Route path="/admin/candidates" element={<ManageCandidates />} />
            <Route path="/admin/hr" element={<ManageHR />} />
            <Route path="/admin/companies" element={<ManageCompanies />} />
            <Route path="/admin/verification-requests" element={<VerificationRequests />} />
            <Route path="/admin/fraud-reports" element={<AdminFraudReports />} />
            <Route path="/admin/blacklist" element={<BlacklistManagement />} />
            <Route path="/admin/audit-logs" element={<AuditLogs />} />
            <Route path="/admin/settings" element={<AdminSettings />} />
            <Route
              path="/admin/*"
              element={<Navigate to="/admin/dashboard" replace />}
            />
          </Route>
        </Route>
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
