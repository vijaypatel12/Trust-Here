import { useState } from 'react';
import {
  Building2,
  Mail,
  Globe,
  ShieldAlert,
  CheckCircle2,
  Clock,
  MapPin,
  FileText,
  Save,
  Loader2,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import DetailRow from '../../components/common/DetailRow';
import IconCardHeader from '../../components/common/IconCardHeader';
import PageHeader from '../../components/common/PageHeader';
import SuccessBanner from '../../components/common/SuccessBanner';
import TextField from '../../components/common/TextField';
import { hasErrors, isValidEmail, isValidWebUrl } from '../../components/common/validation';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

const SAVED_MESSAGE =
  'Company profile updated. Verification status remains governed by OfferTrust Admin review.';

/**
 * Validates the editable company profile fields.
 *
 * @param {{companyName: string, officialEmail: string, website: string}} form - Current form values.
 * @returns {Record<string, string>} Error messages keyed by field; empty when valid.
 */
function validateProfile(form) {
  const errors = {};
  if (!form.companyName.trim()) errors.companyName = 'Company name is required';
  if (!form.officialEmail.trim() || !isValidEmail(form.officialEmail)) {
    errors.officialEmail = 'Valid official email is required';
  }
  if (!form.website.trim() || !isValidWebUrl(form.website)) {
    errors.website = 'Valid website URL (https://…) is required';
  }
  return errors;
}

/**
 * One row of the verification checklist with its done / pending marker.
 *
 * @param {object} props
 * @param {{label: string, completed: boolean}} props.item - Checklist entry.
 */
function ChecklistItem({ item }) {
  const StatusIcon = item.completed ? CheckCircle2 : Clock;

  return (
    <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-white px-3.5 py-2.5 text-xs">
      <span className="text-gray-700">{item.label}</span>
      <span
        className={`inline-flex items-center gap-1 font-semibold ${
          item.completed ? 'text-success-600' : 'text-warning-600'
        }`}
      >
        <StatusIcon className="h-4 w-4" />
        {item.completed ? 'Done' : 'Pending'}
      </span>
    </div>
  );
}

/**
 * Company profile page: editable organization details alongside the
 * admin-controlled verification status and checklist.
 */
export default function CompanyProfile() {
  const { profile, updateProfile } = useCompany();

  const [form, setForm] = useState({
    companyName: profile.companyName,
    officialEmail: profile.officialEmail,
    website: profile.website,
    industry: profile.industry,
    headquarters: profile.headquarters,
    registrationNumber: profile.registrationNumber,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const isVerified = profile.approvedByAdmin && profile.verificationStatus === 'Verified';

  const handleFieldChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSavedMsg('');

    const validationErrors = validateProfile(form);
    setErrors(validationErrors);
    if (hasErrors(validationErrors)) return;

    setSaving(true);
    try {
      await updateProfile(form);
      setSavedMsg(SAVED_MESSAGE);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Profile"
        description="Manage your official organization details and track OfferTrust Admin verification status."
        actions={
          <Badge color={isVerified ? 'success' : 'warning'} dot size="lg">
            Status: {profile.verificationStatus}
          </Badge>
        }
      />

      <CompanyVerificationBanner profile={profile} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Editable profile form */}
        <Card className="lg:col-span-7">
          <IconCardHeader
            icon={Building2}
            title="Organization Details"
            description="Official identity submitted for verification"
          />

          <SuccessBanner size="sm" className="mb-4">
            {savedMsg}
          </SuccessBanner>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <TextField
              label="Company Name"
              icon={Building2}
              type="text"
              value={form.companyName}
              onChange={handleFieldChange('companyName')}
              error={errors.companyName}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Official Email"
                icon={Mail}
                type="email"
                value={form.officialEmail}
                onChange={handleFieldChange('officialEmail')}
                error={errors.officialEmail}
              />
              <TextField
                label="Website"
                icon={Globe}
                type="url"
                value={form.website}
                onChange={handleFieldChange('website')}
                error={errors.website}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Industry"
                type="text"
                value={form.industry}
                onChange={handleFieldChange('industry')}
              />
              <TextField
                label="Headquarters"
                labelIcon={MapPin}
                type="text"
                value={form.headquarters}
                onChange={handleFieldChange('headquarters')}
              />
            </div>

            <TextField
              label="Registration / CIN Number"
              labelIcon={FileText}
              type="text"
              className="font-mono"
              value={form.registrationNumber}
              onChange={handleFieldChange('registrationNumber')}
            />

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                variant="primary"
                disabled={saving}
                icon={saving ? Loader2 : Save}
              >
                {saving ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </Card>

        {/* Verification status & checklist */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <Card.Header>
              <div>
                <Card.Title>Verification Status</Card.Title>
                <Card.Description>Admin approval required for Verified status</Card.Description>
              </div>
              <Badge color={isVerified ? 'success' : 'warning'} dot size="sm">
                {profile.verificationStatus}
              </Badge>
            </Card.Header>

            <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 text-xs space-y-2">
              <DetailRow label="Company ID">
                <span className="font-mono font-semibold text-navy-900">{profile.id}</span>
              </DetailRow>
              <DetailRow label="Verified Domain">
                <span className="font-medium text-navy-900">{profile.domain}</span>
              </DetailRow>
              <DetailRow label="Submitted On">
                <span className="text-navy-900">{formatDate(profile.submittedAt)}</span>
              </DetailRow>
              <DetailRow label="Admin Approval">
                <span
                  className={`font-semibold ${isVerified ? 'text-success-600' : 'text-warning-600'}`}
                >
                  {isVerified ? 'Approved' : 'Pending Review'}
                </span>
              </DetailRow>
            </div>

            <div className="mt-5 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                Verification Checklist
              </p>
              {profile.checklist.map((item) => (
                <ChecklistItem key={item.label} item={item} />
              ))}
            </div>
          </div>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-navy-100 bg-navy-50/60 p-3.5 text-xs text-navy-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
            <span>
              Only OfferTrust Administrators can mark an organization as <strong>Verified</strong> after confirming incorporation and DNS ownership.
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
