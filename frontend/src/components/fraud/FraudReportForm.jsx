import { useState, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  Upload,
  FileText,
  Image as ImageIcon,
  X,
  Eye,
  Send,
  CheckCircle2,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import Card from '../Card';
import Button from '../Button';
import { FRAUD_REPORT_TYPES } from '../../services/verification';

const MAX_EVIDENCE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
]);

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function FraudReportForm({
  offers = [],
  onSubmitReport,
  title = 'Submit Fraud Report',
  subtitle = 'Report suspicious offers, impersonation, or fee demands with supporting evidence.',
}) {
  const fileInputRef = useRef(null);
  const previewUrlsRef = useRef([]);

  const [form, setForm] = useState({
    reportType: FRAUD_REPORT_TYPES[0],
    companyName: '',
    recruiterContact: '',
    offerId: '',
    description: '',
  });
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [previewItem, setPreviewItem] = useState(null);
  const [fileError, setFileError] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const handleFilesSelected = (fileList) => {
    setFileError('');
    if (!fileList || fileList.length === 0) return;

    const accepted = [];
    for (const file of Array.from(fileList)) {
      const lower = file.name.toLowerCase();
      const validExt =
        lower.endsWith('.pdf') ||
        lower.endsWith('.png') ||
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg');

      if (!ALLOWED_MIME_TYPES.has(file.type) && !validExt) {
        setFileError('Only PDF, PNG, and JPG supporting evidence files are allowed.');
        continue;
      }
      if (file.size === 0 || file.size > MAX_EVIDENCE_SIZE) {
        setFileError('Each evidence file must be non-empty and under 10 MB.');
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);

      accepted.push({
        id: `UP-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        name: file.name,
        size: formatBytes(file.size),
        mimeType: file.type || (lower.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
        previewUrl,
        file,
      });
    }

    if (accepted.length > 0) {
      setEvidenceFiles((prev) => [...prev, ...accepted]);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeEvidence = (id) => {
    setEvidenceFiles((prev) => {
      const removed = prev.find((item) => item.id === id);
      if (removed?.previewUrl) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
    if (previewItem?.id === id) setPreviewItem(null);
  };

  const validate = () => {
    const errs = {};
    if (!form.reportType) errs.reportType = 'Please select a report type';
    if (!form.companyName.trim()) errs.companyName = 'Company name is required';
    if (!form.description.trim() || form.description.trim().length < 15) {
      errs.description = 'Description must be at least 15 characters';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmittedMsg('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload = {
        reportType: form.reportType,
        companyName: form.companyName.trim(),
        companyClaimed: form.companyName.trim(),
        recruiterContact: form.recruiterContact.trim() || 'Not specified',
        offerId: form.offerId || 'N/A',
        description: form.description.trim(),
        summary: form.description.trim(),
        evidenceFiles: evidenceFiles.map((f) => ({
          id: f.id,
          name: f.name,
          size: f.size,
          mimeType: f.mimeType,
          previewUrl: f.previewUrl,
          file: f.file,
        })),
      };

      const created = await onSubmitReport(payload);
      setSubmittedMsg(
        `Report ${created?.id || ''} submitted securely with ${evidenceFiles.length} supporting attachment(s) for Admin investigation.`,
      );
      setForm({
        reportType: FRAUD_REPORT_TYPES[0],
        companyName: '',
        recruiterContact: '',
        offerId: '',
        description: '',
      });
      setEvidenceFiles([]);
      setPreviewItem(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <Card.Header>
        <div>
          <Card.Title>{title}</Card.Title>
          <Card.Description>{subtitle}</Card.Description>
        </div>
        <div className="rounded-xl bg-danger-50 p-2 text-danger-600">
          <AlertTriangle className="h-5 w-5" />
        </div>
      </Card.Header>

      {submittedMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 p-3.5 text-sm text-success-600">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {submittedMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Report Type */}
          <div>
            <label htmlFor="reportType" className="mb-1 block text-xs font-medium text-gray-700">
              Report Type
            </label>
            <select
              id="reportType"
              value={form.reportType}
              onChange={(e) => {
                setForm((p) => ({ ...p, reportType: e.target.value }));
                if (errors.reportType) setErrors((p) => ({ ...p, reportType: '' }));
              }}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
            >
              {FRAUD_REPORT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            {errors.reportType && (
              <p className="mt-1 text-xs text-danger-500">{errors.reportType}</p>
            )}
          </div>

          {/* Company Name */}
          <div>
            <label htmlFor="companyName" className="mb-1 block text-xs font-medium text-gray-700">
              Company Name
            </label>
            <input
              id="companyName"
              type="text"
              placeholder="e.g. Apex Global Hiring Co."
              value={form.companyName}
              onChange={(e) => {
                setForm((p) => ({ ...p, companyName: e.target.value }));
                if (errors.companyName) setErrors((p) => ({ ...p, companyName: '' }));
              }}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100 ${
                errors.companyName ? 'border-danger-400' : 'border-gray-300'
              }`}
            />
            {errors.companyName && (
              <p className="mt-1 text-xs text-danger-500">{errors.companyName}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="recruiterContact" className="mb-1 block text-xs font-medium text-gray-700">
              Sender Email / Domain (Optional)
            </label>
            <input
              id="recruiterContact"
              type="text"
              placeholder="e.g. careers.fake@gmail.com"
              value={form.recruiterContact}
              onChange={(e) =>
                setForm((p) => ({ ...p, recruiterContact: e.target.value }))
              }
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <div>
            <label htmlFor="offerId" className="mb-1 block text-xs font-medium text-gray-700">
              Related Offer ID (Optional)
            </label>
            <select
              id="offerId"
              value={form.offerId}
              onChange={(e) => setForm((p) => ({ ...p, offerId: e.target.value }))}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
            >
              <option value="">None / Not uploaded</option>
              {offers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id} — {o.companyName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="description" className="mb-1 block text-xs font-medium text-gray-700">
            Description
          </label>
          <textarea
            id="description"
            rows={4}
            placeholder="Describe suspicious indicators (e.g., fee demand, cloned offer template, mismatched corporate email)…"
            value={form.description}
            onChange={(e) => {
              setForm((p) => ({ ...p, description: e.target.value }));
              if (errors.description) setErrors((p) => ({ ...p, description: '' }));
            }}
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100 ${
              errors.description ? 'border-danger-400' : 'border-gray-300'
            }`}
          />
          {errors.description && (
            <p className="mt-1 text-xs text-danger-500">{errors.description}</p>
          )}
        </div>

        {/* Supporting Evidence Upload */}
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700">
            Supporting Evidence Upload (PDF, PNG, JPG · Max 10 MB each)
          </label>
          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className="cursor-pointer rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50/70 p-5 text-center transition-colors hover:border-navy-400 hover:bg-navy-50/30"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="hidden"
            />
            <Upload className="mx-auto h-6 w-6 text-navy-600" />
            <p className="mt-2 text-xs font-semibold text-navy-900">
              Click to attach screenshots, payment receipts, or PDF offers
            </p>
            <p className="mt-0.5 text-[11px] text-gray-400">
              Encrypted before upload to Python Flask evidence storage
            </p>
          </div>

          {fileError && (
            <p className="mt-1.5 text-xs font-medium text-danger-600">{fileError}</p>
          )}

          {evidenceFiles.length > 0 && (
            <div className="mt-3 space-y-2">
              {evidenceFiles.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ev.mimeType === 'application/pdf' ? (
                      <FileText className="h-4 w-4 shrink-0 text-navy-600" />
                    ) : (
                      <ImageIcon className="h-4 w-4 shrink-0 text-accent-600" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-navy-900">{ev.name}</p>
                      <p className="text-[11px] text-gray-400">{ev.size}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(ev)}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-navy-700 hover:bg-gray-100"
                    >
                      <Eye className="h-3 w-3" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => removeEvidence(ev.id)}
                      aria-label={`Remove ${ev.name}`}
                      className="rounded-lg p-1 text-gray-400 hover:bg-white hover:text-danger-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-navy-100 bg-navy-50/50 p-3 text-xs text-navy-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
          <span>
            Reports remain private to Trust &amp; Safety admins. Supporting evidence is required before any enforcement or blacklist action can occur.
          </span>
        </div>

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            variant="danger"
            disabled={submitting}
            icon={submitting ? Loader2 : Send}
          >
            {submitting ? 'Submitting…' : 'Submit Report'}
          </Button>
        </div>
      </form>

      {/* Evidence Attachment Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
              <div>
                <h4 className="text-sm font-bold text-navy-900">{previewItem.name}</h4>
                <p className="text-xs text-gray-400">{previewItem.size}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-gray-100 p-4">
              {previewItem.mimeType === 'application/pdf' ? (
                <iframe
                  title={previewItem.name}
                  src={previewItem.previewUrl}
                  className="h-[420px] w-full rounded-xl bg-white"
                />
              ) : (
                <img
                  src={previewItem.previewUrl}
                  alt={previewItem.name}
                  className="mx-auto max-h-[420px] rounded-xl object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
