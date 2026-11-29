import { useState } from 'react';
import { Link } from 'react-router-dom';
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
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/helpers';

function generateOfferId() {
  return `OT-TC-2026-${Math.floor(1100 + Math.random() * 8899)}`;
}

export default function IssueOffer() {
  const { profile, createOffer } = useCompany();

  const [form, setForm] = useState({
    candidateName: '',
    candidateEmail: '',
    jobRole: '',
    ctc: '',
    joiningDate: '',
    id: generateOfferId(),
    expiryDate: '',
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [issuedOffer, setIssuedOffer] = useState(null);

  const onChange = (field) => (e) => {
    setForm((p) => ({ ...p, [field]: e.target.value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: '' }));
    if (issuedOffer) setIssuedOffer(null);
  };

  const validate = () => {
    const errs = {};
    if (!form.candidateName.trim()) errs.candidateName = 'Candidate name is required';
    if (!form.candidateEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.candidateEmail)) {
      errs.candidateEmail = 'Valid candidate email is required';
    }
    if (!form.jobRole.trim()) errs.jobRole = 'Job role is required';
    if (!form.ctc.trim()) errs.ctc = 'CTC is required';
    if (!form.joiningDate) errs.joiningDate = 'Joining date is required';
    if (!form.id.trim()) errs.id = 'Offer ID is required';
    if (!form.expiryDate) {
      errs.expiryDate = 'Offer expiry date is required';
    } else if (form.joiningDate && form.expiryDate > form.joiningDate) {
      errs.expiryDate = 'Expiry date should be on or before the joining date';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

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
      setForm({
        candidateName: '',
        candidateEmail: '',
        jobRole: '',
        ctc: '',
        joiningDate: '',
        id: generateOfferId(),
        expiryDate: '',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Issue Offer</h1>
        <p className="mt-1 text-sm text-gray-500">
          Generate a digitally fingerprinted recruitment offer letter registered under {profile.companyName}.
        </p>
      </div>

      <CompanyVerificationBanner profile={profile} compact />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form */}
        <Card className="lg:col-span-7">
          <Card.Header>
            <div>
              <Card.Title>Offer Generation Form</Card.Title>
              <Card.Description>All fields are recorded in your company offer registry</Card.Description>
            </div>
          </Card.Header>

          {issuedOffer && (
            <div className="mb-5 flex flex-col gap-3 rounded-xl border border-success-200 bg-success-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success-600" />
                <div>
                  <p className="text-sm font-semibold text-success-600">
                    Offer {issuedOffer.id} Issued
                  </p>
                  <p className="text-xs text-gray-600">
                    Signature hash <code className="font-mono">{issuedOffer.signatureHash}</code> registered.
                  </p>
                </div>
              </div>
              <Link to="/company/offers">
                <Button variant="primary" size="sm" iconRight={ArrowRight}>
                  Manage Offers
                </Button>
              </Link>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="candidateName" className="mb-1 block text-xs font-medium text-gray-700">
                  Candidate Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    id="candidateName"
                    type="text"
                    placeholder="e.g. Priya Sharma"
                    value={form.candidateName}
                    onChange={onChange('candidateName')}
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                      errors.candidateName ? 'border-danger-400' : 'border-gray-300'
                    }`}
                  />
                </div>
                {errors.candidateName && (
                  <p className="mt-1 text-xs text-danger-500">{errors.candidateName}</p>
                )}
              </div>

              <div>
                <label htmlFor="candidateEmail" className="mb-1 block text-xs font-medium text-gray-700">
                  Candidate Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    id="candidateEmail"
                    type="email"
                    placeholder="e.g. candidate@example.com"
                    value={form.candidateEmail}
                    onChange={onChange('candidateEmail')}
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                      errors.candidateEmail ? 'border-danger-400' : 'border-gray-300'
                    }`}
                  />
                </div>
                {errors.candidateEmail && (
                  <p className="mt-1 text-xs text-danger-500">{errors.candidateEmail}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="jobRole" className="mb-1 block text-xs font-medium text-gray-700">
                  Job Role
                </label>
                <div className="relative">
                  <Briefcase className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    id="jobRole"
                    type="text"
                    placeholder="e.g. Senior React Developer"
                    value={form.jobRole}
                    onChange={onChange('jobRole')}
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                      errors.jobRole ? 'border-danger-400' : 'border-gray-300'
                    }`}
                  />
                </div>
                {errors.jobRole && (
                  <p className="mt-1 text-xs text-danger-500">{errors.jobRole}</p>
                )}
              </div>

              <div>
                <label htmlFor="ctc" className="mb-1 block text-xs font-medium text-gray-700">
                  CTC
                </label>
                <div className="relative">
                  <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    id="ctc"
                    type="text"
                    placeholder="e.g. ₹22,00,000"
                    value={form.ctc}
                    onChange={onChange('ctc')}
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                      errors.ctc ? 'border-danger-400' : 'border-gray-300'
                    }`}
                  />
                </div>
                {errors.ctc && (
                  <p className="mt-1 text-xs text-danger-500">{errors.ctc}</p>
                )}
              </div>
            </div>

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
                    onChange={onChange('id')}
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-3 font-mono text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                      errors.id ? 'border-danger-400' : 'border-gray-300'
                    }`}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  icon={RefreshCw}
                  onClick={() => setForm((p) => ({ ...p, id: generateOfferId() }))}
                >
                  Regenerate
                </Button>
              </div>
              {errors.id && (
                <p className="mt-1 text-xs text-danger-500">{errors.id}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="joiningDate" className="mb-1 block text-xs font-medium text-gray-700">
                  Joining Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    id="joiningDate"
                    type="date"
                    value={form.joiningDate}
                    onChange={onChange('joiningDate')}
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                      errors.joiningDate ? 'border-danger-400' : 'border-gray-300'
                    }`}
                  />
                </div>
                {errors.joiningDate && (
                  <p className="mt-1 text-xs text-danger-500">{errors.joiningDate}</p>
                )}
              </div>

              <div>
                <label htmlFor="expiryDate" className="mb-1 block text-xs font-medium text-gray-700">
                  Offer Expiry Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    id="expiryDate"
                    type="date"
                    value={form.expiryDate}
                    onChange={onChange('expiryDate')}
                    className={`w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                      errors.expiryDate ? 'border-danger-400' : 'border-gray-300'
                    }`}
                  />
                </div>
                {errors.expiryDate && (
                  <p className="mt-1 text-xs text-danger-500">{errors.expiryDate}</p>
                )}
              </div>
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

        {/* Live Offer Letter Preview */}
        <Card className="lg:col-span-5 flex flex-col justify-between" gradient>
          <div>
            <Card.Header>
              <div>
                <Card.Title>Offer Summary Preview</Card.Title>
                <Card.Description>Live preview of registry entry</Card.Description>
              </div>
              <Badge
                color={profile.approvedByAdmin ? 'success' : 'warning'}
                size="sm"
              >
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
                  {form.id || 'OT-TC-2026'}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-500">Candidate</span>
                  <span className="font-semibold text-navy-900">
                    {form.candidateName || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Email</span>
                  <span className="text-gray-700">{form.candidateEmail || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Job Role</span>
                  <span className="font-medium text-navy-900">{form.jobRole || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Offered CTC</span>
                  <span className="font-bold text-navy-900">{form.ctc || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Joining Date</span>
                  <span className="text-gray-700">
                    {form.joiningDate ? formatDate(form.joiningDate) : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Offer Expiry</span>
                  <span className="text-gray-700">
                    {form.expiryDate ? formatDate(form.expiryDate) : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs text-gray-500">
            Issued offers receive a unique cryptographic hash so candidates and verifiers can validate authenticity without exposing private salary data publicly.
          </p>
        </Card>
      </div>
    </div>
  );
}
