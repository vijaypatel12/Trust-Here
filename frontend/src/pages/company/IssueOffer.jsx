import { useState } from 'react';
import {
  User,
  Mail,
  Briefcase,
  IndianRupee,
  Calendar,
  Hash,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  FileCheck2,
  Loader2,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import DetailRow from '../../components/common/DetailRow';
import PageHeader from '../../components/common/PageHeader';
import TextField from '../../components/common/TextField';
import { hasErrors, isValidEmail } from '../../components/common/validation';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

const OFFER_ID_PREFIX = 'OT-TC-2026';
/** Inclusive lower bound and size of the random numeric suffix range (1100–9998). */
const OFFER_ID_SUFFIX_MIN = 1100;
const OFFER_ID_SUFFIX_RANGE = 8899;

/** Shown in the preview for fields the user has not filled in yet. */
const EMPTY_VALUE = '—';

/**
 * Generates a candidate offer id in the company's registry format.
 *
 * @returns {string} Offer id such as `OT-TC-2026-4821`.
 */
function generateOfferId() {
  const suffix = Math.floor(OFFER_ID_SUFFIX_MIN + Math.random() * OFFER_ID_SUFFIX_RANGE);
  return `${OFFER_ID_PREFIX}-${suffix}`;
}

/**
 * Creates a blank offer form with a freshly generated offer id.
 *
 * @returns {object} Initial form values.
 */
function createEmptyForm() {
  return {
    candidateName: '',
    candidateEmail: '',
    jobRole: '',
    ctc: '',
    joiningDate: '',
    id: generateOfferId(),
    expiryDate: '',
  };
}

/**
 * Validates the offer form.
 *
 * @param {object} form - Current form values.
 * @returns {Record<string, string>} Error messages keyed by field; empty when valid.
 */
function validateOffer(form) {
  const errors = {};
  if (!form.candidateName.trim()) errors.candidateName = 'Candidate name is required';
  if (!form.candidateEmail.trim() || !isValidEmail(form.candidateEmail)) {
    errors.candidateEmail = 'Valid candidate email is required';
  }
  if (!form.jobRole.trim()) errors.jobRole = 'Job role is required';
  if (!form.ctc.trim()) errors.ctc = 'CTC is required';
  if (!form.joiningDate) errors.joiningDate = 'Joining date is required';
  if (!form.id.trim()) errors.id = 'Offer ID is required';
  if (!form.expiryDate) {
    errors.expiryDate = 'Offer expiry date is required';
  } else if (form.joiningDate && form.expiryDate > form.joiningDate) {
    // ISO yyyy-mm-dd strings compare chronologically.
    errors.expiryDate = 'Expiry date should be on or before the joining date';
  }
  return errors;
}

/**
 * Confirmation shown after an offer has been issued, linking to the registry.
 *
 * @param {object} props
 * @param {{id: string, signatureHash: string}} props.offer - The offer that was just issued.
 */
function IssuedOfferNotice({ offer }) {
  return (
    <div
      role="status"
      className="mb-5 flex flex-col gap-3 rounded-xl border border-success-200 bg-success-50 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success-600" />
        <div>
          <p className="text-sm font-semibold text-success-600">Offer {offer.id} Issued</p>
          <p className="text-xs text-gray-600">
            Signature hash <code className="font-mono">{offer.signatureHash}</code> registered.
          </p>
        </div>
      </div>
      <Button to="/company/offers" className="self-start sm:self-auto" variant="primary" size="sm" iconRight={ArrowRight}>
        Manage Offers
      </Button>
    </div>
  );
}

/**
 * Live preview of the registry entry that will be created from the form.
 *
 * @param {object} props
 * @param {object} props.profile - Issuing company profile.
 * @param {object} props.form - Current form values.
 */
function OfferSummaryPreview({ profile, form }) {
  return (
    <Card className="lg:col-span-5 flex flex-col justify-between" gradient>
      <div>
        <Card.Header>
          <div>
            <Card.Title>Offer Summary Preview</Card.Title>
            <Card.Description>Live preview of registry entry</Card.Description>
          </div>
          <Badge color={profile.approvedByAdmin ? 'success' : 'warning'} size="sm">
            {profile.verificationStatus}
          </Badge>
        </Card.Header>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card space-y-4">
          <div className="flex items-start justify-between border-b border-gray-100 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                Issuing Company
              </p>
              <p className="text-base font-bold text-navy-900">{profile.companyName}</p>
              <p className="text-xs text-gray-500">{profile.officialEmail}</p>
            </div>
            <span className="rounded-lg bg-navy-50 px-2.5 py-1 font-mono text-xs font-semibold text-navy-700">
              {form.id || OFFER_ID_PREFIX}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <DetailRow label="Candidate">
              <span className="font-semibold text-navy-900">
                {form.candidateName || EMPTY_VALUE}
              </span>
            </DetailRow>
            <DetailRow label="Email">
              <span className="text-gray-700">{form.candidateEmail || EMPTY_VALUE}</span>
            </DetailRow>
            <DetailRow label="Job Role">
              <span className="font-medium text-navy-900">{form.jobRole || EMPTY_VALUE}</span>
            </DetailRow>
            <DetailRow label="Offered CTC">
              <span className="font-bold text-navy-900">{form.ctc || EMPTY_VALUE}</span>
            </DetailRow>
            <DetailRow label="Joining Date">
              <span className="text-gray-700">
                {form.joiningDate ? formatDate(form.joiningDate) : EMPTY_VALUE}
              </span>
            </DetailRow>
            <DetailRow label="Offer Expiry">
              <span className="text-gray-700">
                {form.expiryDate ? formatDate(form.expiryDate) : EMPTY_VALUE}
              </span>
            </DetailRow>
          </div>
        </div>
      </div>

      <p className="mt-4 text-xs text-gray-500">
        Issued offers receive a unique cryptographic hash so candidates and verifiers can validate authenticity without exposing private salary data publicly.
      </p>
    </Card>
  );
}

/**
 * Company page for issuing a digitally fingerprinted offer: validated form
 * on the left, live registry-entry preview on the right.
 */
export default function IssueOffer() {
  const { profile, createOffer } = useCompany();

  const [form, setForm] = useState(createEmptyForm);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [issuedOffer, setIssuedOffer] = useState(null);

  const handleFieldChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
    if (issuedOffer) setIssuedOffer(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationErrors = validateOffer(form);
    setErrors(validationErrors);
    if (hasErrors(validationErrors)) return;

    setSubmitting(true);
    try {
      const saved = await createOffer({
        id: form.id.trim(),
        candidateName: form.candidateName.trim(),
        candidateEmail: form.candidateEmail.trim(),
        jobRole: form.jobRole.trim(),
        ctc: form.ctc.trim(),
        joiningDate: form.joiningDate,
        expiryDate: form.expiryDate,
      });
      setIssuedOffer(saved);
      setForm(createEmptyForm());
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Issue Offer"
        description={`Generate a digitally fingerprinted recruitment offer letter registered under ${profile.companyName}.`}
      />

      <CompanyVerificationBanner profile={profile} compact />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <Card.Header>
            <div>
              <Card.Title>Offer Generation Form</Card.Title>
              <Card.Description>All fields are recorded in your company offer registry</Card.Description>
            </div>
          </Card.Header>

          {issuedOffer && <IssuedOfferNotice offer={issuedOffer} />}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="candidateName"
                label="Candidate Name"
                icon={User}
                type="text"
                placeholder="e.g. Priya Sharma"
                value={form.candidateName}
                onChange={handleFieldChange('candidateName')}
                error={errors.candidateName}
              />
              <TextField
                id="candidateEmail"
                label="Candidate Email"
                icon={Mail}
                type="email"
                placeholder="e.g. candidate@example.com"
                value={form.candidateEmail}
                onChange={handleFieldChange('candidateEmail')}
                error={errors.candidateEmail}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="jobRole"
                label="Job Role"
                icon={Briefcase}
                type="text"
                placeholder="e.g. Senior React Developer"
                value={form.jobRole}
                onChange={handleFieldChange('jobRole')}
                error={errors.jobRole}
              />
              <TextField
                id="ctc"
                label="CTC"
                icon={IndianRupee}
                type="text"
                placeholder="e.g. ₹22,00,000"
                value={form.ctc}
                onChange={handleFieldChange('ctc')}
                error={errors.ctc}
              />
            </div>

            {/* Offer ID keeps custom markup: the input shares its row with the Regenerate button. */}
            <div>
              <label htmlFor="offerId" className="mb-1 block text-xs font-medium text-gray-700">
                Offer ID
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    id="offerId"
                    type="text"
                    value={form.id}
                    onChange={handleFieldChange('id')}
                    aria-invalid={errors.id ? true : undefined}
                    aria-describedby={errors.id ? 'offerId-error' : undefined}
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-3 font-mono text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                      errors.id ? 'border-danger-400' : 'border-gray-300'
                    }`}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  icon={RefreshCw}
                  onClick={() => setForm((prev) => ({ ...prev, id: generateOfferId() }))}
                >
                  Regenerate
                </Button>
              </div>
              {errors.id && (
                <p id="offerId-error" className="mt-1 text-xs text-danger-500">
                  {errors.id}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="joiningDate"
                label="Joining Date"
                icon={Calendar}
                type="date"
                value={form.joiningDate}
                onChange={handleFieldChange('joiningDate')}
                error={errors.joiningDate}
              />
              <TextField
                id="expiryDate"
                label="Offer Expiry Date"
                icon={Calendar}
                type="date"
                value={form.expiryDate}
                onChange={handleFieldChange('expiryDate')}
                error={errors.expiryDate}
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                variant="primary"
                disabled={submitting}
                icon={submitting ? Loader2 : FileCheck2}
              >
                {submitting ? 'Generating Offer…' : 'Generate & Issue Offer'}
              </Button>
            </div>
          </form>
        </Card>

        <OfferSummaryPreview profile={profile} form={form} />
      </div>
    </div>
  );
}
