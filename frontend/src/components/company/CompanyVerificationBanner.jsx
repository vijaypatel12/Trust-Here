import { Link } from 'react-router-dom';
import { Clock, ShieldCheck, AlertCircle, ArrowRight } from 'lucide-react';
import Badge from '../Badge';

const VERIFIED_STATUS = 'Verified';
const REJECTED_STATUS = 'Rejected';

/**
 * Banner summarising a company's OfferTrust verification standing. Shows a
 * success strip for admin-approved companies, otherwise a warning with the
 * current status and a link to the profile page. Renders nothing without a
 * profile.
 *
 * @param {object} props
 * @param {object} [props.profile] - Company profile.
 * @param {string} props.profile.companyName - Company display name.
 * @param {string} props.profile.verificationStatus - Current verification status label.
 * @param {boolean} props.profile.approvedByAdmin - Whether an admin has approved the company.
 * @param {boolean} [props.compact=false] - Hide the explanatory paragraph on unverified banners.
 */
export default function CompanyVerificationBanner({ profile, compact = false }) {
  if (!profile) return null;

  const isVerified = profile.approvedByAdmin && profile.verificationStatus === VERIFIED_STATUS;

  if (isVerified) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-success-200 bg-success-50/70 px-4 py-3 text-sm">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 shrink-0 text-success-600" />
          <div>
            <span className="font-semibold text-navy-900">{profile.companyName}</span>
            <span className="ml-2 text-xs text-gray-600">
              Official OfferTrust Verified Organization
            </span>
          </div>
        </div>
        <Badge color="success" dot size="sm">Verified</Badge>
      </div>
    );
  }

  const isRejected = profile.verificationStatus === REJECTED_STATUS;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-warning-200 bg-warning-50/80 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        {isRejected ? (
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger-600" />
        ) : (
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-warning-600" />
        )}
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-navy-900">
              Company Verification Status:
            </span>
            <Badge color={isRejected ? 'danger' : 'warning'} dot size="sm">
              {profile.verificationStatus}
            </Badge>
          </div>
          {!compact && (
            <p className="mt-0.5 text-xs text-gray-700">
              Your company profile has not yet been approved by an OfferTrust Administrator. Verified organization badges are granted only after domain &amp; entity approval.
            </p>
          )}
        </div>
      </div>

      <Link
        to="/company/profile"
        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-navy-700 hover:text-navy-900"
      >
        View Profile Status
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
