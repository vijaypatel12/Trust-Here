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
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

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

  const validate = () => {
    const errs = {};
    if (!form.companyName.trim()) errs.companyName = 'Company name is required';
    if (!form.officialEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.officialEmail)) {
      errs.officialEmail = 'Valid official email is required';
    }
    if (!form.website.trim() || !/^https?:\/\/.+\..+/.test(form.website)) {
      errs.website = 'Valid website URL (https://…) is required';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSavedMsg('');
    if (!validate()) return;

    setSaving(true);
    try {
      await updateProfile(form);
      setSavedMsg('Company profile updated. Verification status remains governed by OfferTrust Admin review.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Company Profile</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage your official organization details and track OfferTrust Admin verification status.
          </p>
        </div>

        <Badge
          color={isVerified ? 'success' : 'warning'}
          dot
          size="lg"
        >
          Status: {profile.verificationStatus}
        </Badge>
      </div>

      <CompanyVerificationBanner profile={profile} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Editable Profile Form */}
        <Card className="lg:col-span-7">
          <Card.Header>
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <Card.Title>Organization Details</Card.Title>
                <Card.Description>Official identity submitted for verification</Card.Description>
              </div>
            </div>
          </Card.Header>

          {savedMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 p-3 text-xs font-medium text-success-600">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {savedMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Company Name</label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={form.companyName}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, companyName: e.target.value }));
                    if (errors.companyName) setErrors((p) => ({ ...p, companyName: '' }));
                  }}
                  className="w-full rounded-xl border border-gray-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
                />
              </div>
              {errors.companyName && (
                <p className="mt-1 text-xs text-danger-500">{errors.companyName}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">Official Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    type="email"
                    value={form.officialEmail}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, officialEmail: e.target.value }));
                      if (errors.officialEmail) setErrors((p) => ({ ...p, officialEmail: '' }));
                    }}
                    className="w-full rounded-xl border border-gray-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
                  />
                </div>
                {errors.officialEmail && (
                  <p className="mt-1 text-xs text-danger-500">{errors.officialEmail}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">Website</label>
                <div className="relative">
                  <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    type="url"
                    value={form.website}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, website: e.target.value }));
                      if (errors.website) setErrors((p) => ({ ...p, website: '' }));
                    }}
                    className="w-full rounded-xl border border-gray-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
                  />
                </div>
                {errors.website && (
                  <p className="mt-1 text-xs text-danger-500">{errors.website}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">Industry</label>
                <input
                  type="text"
                  value={form.industry}
                  onChange={(e) => setForm((p) => ({ ...p, industry: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-gray-700">
                  <MapPin className="h-3.5 w-3.5 text-gray-400" />
                  Headquarters
                </label>
                <input
                  type="text"
                  value={form.headquarters}
                  onChange={(e) => setForm((p) => ({ ...p, headquarters: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-gray-700">
                <FileText className="h-3.5 w-3.5 text-gray-400" />
                Registration / CIN Number
              </label>
              <input
                type="text"
                value={form.registrationNumber}
                onChange={(e) => setForm((p) => ({ ...p, registrationNumber: e.target.value }))}
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
              />
            </div>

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

        {/* Verification Status & Checklist */}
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
              <div className="flex justify-between">
                <span className="text-gray-500">Company ID</span>
                <span className="font-mono font-semibold text-navy-900">{profile.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Verified Domain</span>
                <span className="font-medium text-navy-900">{profile.domain}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Submitted On</span>
                <span className="text-navy-900">{formatDate(profile.submittedAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Admin Approval</span>
                <span className={isVerified ? 'font-semibold text-success-600' : 'font-semibold text-warning-600'}>
                  {isVerified ? 'Approved' : 'Pending Review'}
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                Verification Checklist
              </p>
              {profile.checklist.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-xl border border-gray-100 bg-white px-3.5 py-2.5 text-xs"
                >
                  <span className="text-gray-700">{item.label}</span>
                  {item.completed ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-success-600">
                      <CheckCircle2 className="h-4 w-4" />
                      Done
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-warning-600">
                      <Clock className="h-4 w-4" />
                      Pending
                    </span>
                  )}
                </div>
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
