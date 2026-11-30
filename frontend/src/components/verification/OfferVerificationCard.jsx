import { useState } from 'react';
import {
  User,
  Building2,
  Briefcase,
  IndianRupee,
  Hash,
  Calendar,
  ShieldCheck,
  Clock,
  XCircle,
  CalendarOff,
  Lock,
} from 'lucide-react';
import Card from '../Card';
import Badge from '../Badge';
import MaskedValue from '../common/MaskedValue';
import { formatDate } from '../../utils/helpers';

/** Status shown when a record's status is missing or unrecognised. */
const FALLBACK_STATUS = 'Pending';
const NOT_EXTRACTED = 'Not extracted';

/** CTC visibility modes: the owner may toggle a masked value; protected never exposes it. */
const CTC_VISIBILITY = Object.freeze({ OWNER: 'owner', PROTECTED: 'protected' });

const STATUS_META = {
  Verified: {
    badgeColor: 'success',
    icon: ShieldCheck,
    boxClass: 'border-success-200 bg-success-50 text-success-600',
    headline: 'Verified Against Registry',
    fallbackReason:
      'Document fields and cryptographic hash were confirmed by the Flask backend and issuer registry.',
  },
  Pending: {
    badgeColor: 'warning',
    icon: Clock,
    boxClass: 'border-warning-200 bg-warning-50 text-warning-600',
    headline: 'Pending Backend Verification',
    fallbackReason:
      'Awaiting Python Flask verification pipeline and authorized company signatory confirmation.',
  },
  Rejected: {
    badgeColor: 'danger',
    icon: XCircle,
    boxClass: 'border-danger-200 bg-danger-50 text-danger-600',
    headline: 'Rejected — Verification Failed',
    fallbackReason:
      'This offer document could not be authenticated and must not be treated as genuine.',
  },
  Expired: {
    badgeColor: 'gray',
    icon: CalendarOff,
    boxClass: 'border-gray-200 bg-gray-100 text-gray-700',
    headline: 'Expired Offer',
    fallbackReason:
      'This offer passed its stated expiry deadline prior to acceptance or completion.',
  },
};

/**
 * Builds the extracted-metadata tiles for an offer record.
 *
 * @param {object} record - Offer record.
 * @returns {Array<{label: string, value: string, icon: import('react').ComponentType, mono?: boolean}>}
 */
function buildExtractedFields(record) {
  const issueDate = record.issueDate || record.uploadDate;
  return [
    { label: 'Candidate Name', value: record.candidateName || NOT_EXTRACTED, icon: User },
    { label: 'Company Name', value: record.companyName || NOT_EXTRACTED, icon: Building2 },
    { label: 'Job Role', value: record.jobRole || NOT_EXTRACTED, icon: Briefcase },
    {
      label: 'Offer ID',
      value: record.offerId || record.id || 'Not assigned',
      icon: Hash,
      mono: true,
    },
    {
      label: 'Issue Date',
      value: issueDate ? formatDate(issueDate) : NOT_EXTRACTED,
      icon: Calendar,
    },
  ];
}

/**
 * Card summarising an offer's extracted metadata and backend verification
 * status. CTC is never shown in clear text by default: the owner can toggle a
 * masked value, while protected views only see a consent-required notice.
 * Renders nothing without a record.
 *
 * @param {object} props
 * @param {object} [props.record] - Offer record (status, extracted fields, ctc, dates).
 * @param {'owner'|'protected'} [props.ctcVisibility='owner'] - Who is viewing the CTC.
 * @param {string} [props.title] - Card title.
 * @param {string} [props.subtitle] - Card description.
 */
export default function OfferVerificationCard({
  record,
  ctcVisibility = CTC_VISIBILITY.OWNER,
  title = 'Offer Verification Result',
  subtitle = 'Extracted offer metadata and backend verification status',
}) {
  const [revealCtc, setRevealCtc] = useState(false);

  if (!record) return null;

  const statusKey = STATUS_META[record.status] ? record.status : FALLBACK_STATUS;
  const meta = STATUS_META[statusKey];
  const StatusIcon = meta.icon;
  const isCtcProtected = ctcVisibility === CTC_VISIBILITY.PROTECTED || !record.ctc;

  return (
    <Card>
      <Card.Header>
        <div>
          <Card.Title>{title}</Card.Title>
          <Card.Description>{subtitle}</Card.Description>
        </div>
        <Badge color={meta.badgeColor} dot size="md">
          {statusKey}
        </Badge>
      </Card.Header>

      {/* Verification status callout */}
      <div className={`mb-5 flex items-start gap-3 rounded-xl border p-3.5 text-xs ${meta.boxClass}`}>
        <StatusIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-semibold">{meta.headline}</p>
          <p className="mt-0.5 leading-relaxed opacity-90">
            {record.statusReason || record.notes || meta.fallbackReason}
          </p>
          {record.expiryDate && (
            <p className="mt-1 font-medium">
              Offer Validity / Expiry Date: {formatDate(record.expiryDate)}
            </p>
          )}
        </div>
      </div>

      {/* Extracted information grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {buildExtractedFields(record).map(({ label, value, icon: Icon, mono }) => (
          <div key={label} className="rounded-xl border border-gray-100 bg-gray-50/80 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-gray-400">
              <Icon className="h-3.5 w-3.5 text-navy-600" />
              {label}
            </p>
            <p
              className={`mt-1.5 truncate text-sm font-semibold text-navy-900 ${
                mono ? 'font-mono' : ''
              }`}
              title={String(value)}
            >
              {value}
            </p>
          </div>
        ))}

        {/* CTC (privacy-preserving) */}
        <div className="rounded-xl border border-navy-100 bg-navy-50/40 p-3.5">
          <p className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-gray-500">
            <span className="inline-flex items-center gap-1.5">
              <IndianRupee className="h-3.5 w-3.5 text-navy-600" />
              CTC (Private)
            </span>
            <Lock className="h-3 w-3 text-navy-600" />
          </p>
          <div className="mt-1.5">
            {isCtcProtected ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700">
                <Lock className="h-3.5 w-3.5" />
                Protected (Consent Required)
              </span>
            ) : (
              <MaskedValue
                value={record.ctc}
                revealed={revealCtc}
                onToggle={() => setRevealCtc((v) => !v)}
                subject="CTC"
                valueClassName="font-bold"
                buttonHoverClassName="hover:bg-white"
              />
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
