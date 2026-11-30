import { useState, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  Upload,
  FileText,
  Image as ImageIcon,
  X,
  Eye,
  Send,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import Card from '../Card';
import Button from '../Button';
import Modal from '../common/Modal';
import SuccessBanner from '../common/SuccessBanner';
import TextField from '../common/TextField';
import formatBytes, { megabytesToBytes } from '../common/formatBytes';
import { FRAUD_REPORT_TYPES } from '../../services/verification';

const MAX_EVIDENCE_SIZE_MB = 10;
const MAX_EVIDENCE_SIZE = megabytesToBytes(MAX_EVIDENCE_SIZE_MB);

const PDF_MIME_TYPE = 'application/pdf';
const FALLBACK_IMAGE_MIME_TYPE = 'image/png';
const ALLOWED_MIME_TYPES = new Set([PDF_MIME_TYPE, 'image/png', 'image/jpeg', 'image/jpg']);
const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg'];
const FILE_INPUT_ACCEPT = '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg';

/** Minimum number of characters required in the report description. */
const MIN_DESCRIPTION_LENGTH = 15;

const EVIDENCE_LABEL_ID = 'fraud-evidence-label';

const createEmptyForm = () => ({
  reportType: FRAUD_REPORT_TYPES[0],
  companyName: '',
  recruiterContact: '',
  offerId: '',
  description: '',
});

/**
 * Checks an evidence file against the type and size rules.
 *
 * @param {File} file - File chosen by the user.
 * @returns {string} An error message, or an empty string when the file is acceptable.
 */
function getEvidenceFileError(file) {
  const lowerName = file.name.toLowerCase();
  const hasAllowedExtension = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

  if (!ALLOWED_MIME_TYPES.has(file.type) && !hasAllowedExtension) {
    return 'Only PDF, PNG, and JPG supporting evidence files are allowed.';
  }
  if (file.size === 0 || file.size > MAX_EVIDENCE_SIZE) {
    return `Each evidence file must be non-empty and under ${MAX_EVIDENCE_SIZE_MB} MB.`;
  }
  return '';
}

/**
 * Wraps an accepted file in the evidence record used by the form and payload.
 *
 * @param {File} file - Accepted evidence file.
 * @param {string} previewUrl - Object URL created for previewing the file.
 * @returns {{id: string, name: string, size: string, mimeType: string, previewUrl: string, file: File}}
 */
function toEvidenceItem(file, previewUrl) {
  const inferredMimeType = file.name.toLowerCase().endsWith('.pdf')
    ? PDF_MIME_TYPE
    : FALLBACK_IMAGE_MIME_TYPE;

  return {
    id: `UP-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    name: file.name,
    size: formatBytes(file.size),
    mimeType: file.type || inferredMimeType,
    previewUrl,
    file,
  };
}

/**
 * Validates the report fields.
 *
 * @param {{reportType: string, companyName: string, description: string}} form - Current form values.
 * @returns {Record<string, string>} Error messages keyed by field; empty when valid.
 */
function validateReport(form) {
  const errors = {};
  if (!form.reportType) errors.reportType = 'Please select a report type';
  if (!form.companyName.trim()) errors.companyName = 'Company name is required';
  if (form.description.trim().length < MIN_DESCRIPTION_LENGTH) {
    errors.description = `Description must be at least ${MIN_DESCRIPTION_LENGTH} characters`;
  }
  return errors;
}

/**
 * List of attached evidence files with preview and remove actions.
 *
 * @param {object} props
 * @param {Array<object>} props.files - Attached evidence items.
 * @param {(item: object) => void} props.onPreview - Opens the preview dialog for an item.
 * @param {(id: string) => void} props.onRemove - Removes an item by id.
 */
function EvidenceFileList({ files, onPreview, onRemove }) {
  if (files.length === 0) return null;

  return (
    <ul className="mt-3 space-y-2">
      {files.map((ev) => (
        <li
          key={ev.id}
          className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {ev.mimeType === PDF_MIME_TYPE ? (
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
              onClick={() => onPreview(ev)}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-navy-700 hover:bg-gray-100"
            >
              <Eye className="h-3 w-3" />
              Preview
            </button>
            <button
              type="button"
              onClick={() => onRemove(ev.id)}
              aria-label={`Remove ${ev.name}`}
              className="rounded-lg p-1 text-gray-400 hover:bg-white hover:text-danger-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Dialog previewing an attached evidence file (PDF frame or image).
 *
 * @param {object} props
 * @param {{name: string, size: string, mimeType: string, previewUrl: string}} props.item - Evidence item to preview.
 * @param {() => void} props.onClose - Called when the dialog is dismissed.
 */
function EvidencePreviewModal({ item, onClose }) {
  return (
    <Modal
      onClose={onClose}
      label={`Evidence preview: ${item.name}`}
      className="max-w-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
        <div>
          <h4 className="text-sm font-bold text-navy-900">{item.name}</h4>
          <p className="text-xs text-gray-400">{item.size}</p>
        </div>
        <Modal.CloseButton
          onClick={onClose}
          label="Close preview"
          className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        />
      </div>
      <div className="bg-gray-100 p-4">
        {item.mimeType === PDF_MIME_TYPE ? (
          <iframe
            title={item.name}
            src={item.previewUrl}
            className="h-[420px] w-full rounded-xl bg-white"
          />
        ) : (
          <img
            src={item.previewUrl}
            alt={item.name}
            className="mx-auto max-h-[420px] rounded-xl object-contain"
          />
        )}
      </div>
    </Modal>
  );
}

/**
 * Fraud report form with validated fields and supporting-evidence uploads
 * (PDF/PNG/JPG, previewable before submission).
 *
 * @param {object} props
 * @param {Array<{id: string, companyName: string}>} [props.offers=[]] - The reporter's offers, selectable as the related offer.
 * @param {(payload: object) => Promise<{id?: string}|undefined>} props.onSubmitReport
 *   - Submits the report payload and resolves with the created report.
 * @param {string} [props.title] - Card title.
 * @param {string} [props.subtitle] - Card description.
 */
export default function FraudReportForm({
  offers = [],
  onSubmitReport,
  title = 'Submit Fraud Report',
  subtitle = 'Report suspicious offers, impersonation, or fee demands with supporting evidence.',
}) {
  const fileInputRef = useRef(null);
  const previewUrlsRef = useRef([]);

  const [form, setForm] = useState(createEmptyForm);
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [previewItem, setPreviewItem] = useState(null);
  const [fileError, setFileError] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');

  // Release every preview object URL created by this form when it unmounts.
  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const openFilePicker = () => fileInputRef.current?.click();

  const handleFieldChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleFilesSelected = (fileList) => {
    setFileError('');
    if (!fileList || fileList.length === 0) return;

    const accepted = [];
    for (const file of Array.from(fileList)) {
      const error = getEvidenceFileError(file);
      if (error) {
        setFileError(error);
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);
      accepted.push(toEvidenceItem(file, previewUrl));
    }

    if (accepted.length > 0) {
      setEvidenceFiles((prev) => [...prev, ...accepted]);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeEvidence = (id) => {
    const removed = evidenceFiles.find((item) => item.id === id);
    if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
    setEvidenceFiles((prev) => prev.filter((item) => item.id !== id));
    if (previewItem?.id === id) setPreviewItem(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmittedMsg('');

    const validationErrors = validateReport(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setSubmitting(true);
    try {
      const companyName = form.companyName.trim();
      const description = form.description.trim();

      const created = await onSubmitReport({
        reportType: form.reportType,
        companyName,
        companyClaimed: companyName,
        recruiterContact: form.recruiterContact.trim() || 'Not specified',
        offerId: form.offerId || 'N/A',
        description,
        summary: description,
        evidenceFiles: evidenceFiles.map(({ id, name, size, mimeType, previewUrl, file }) => ({
          id,
          name,
          size,
          mimeType,
          previewUrl,
          file,
        })),
      });
      setSubmittedMsg(
        `Report ${created?.id || ''} submitted securely with ${evidenceFiles.length} supporting attachment(s) for Admin investigation.`,
      );
      setForm(createEmptyForm());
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

      <SuccessBanner emphasis={false} size="lg" className="mb-4">
        {submittedMsg}
      </SuccessBanner>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            as="select"
            id="reportType"
            label="Report Type"
            value={form.reportType}
            onChange={handleFieldChange('reportType')}
            error={errors.reportType}
          >
            {FRAUD_REPORT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </TextField>

          <TextField
            id="companyName"
            label="Company Name"
            type="text"
            placeholder="e.g. Apex Global Hiring Co."
            value={form.companyName}
            onChange={handleFieldChange('companyName')}
            error={errors.companyName}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="recruiterContact"
            label="Sender Email / Domain (Optional)"
            type="text"
            placeholder="e.g. careers.fake@gmail.com"
            value={form.recruiterContact}
            onChange={handleFieldChange('recruiterContact')}
          />

          <TextField
            as="select"
            id="offerId"
            label="Related Offer ID (Optional)"
            value={form.offerId}
            onChange={handleFieldChange('offerId')}
          >
            <option value="">None / Not uploaded</option>
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.id} — {o.companyName}
              </option>
            ))}
          </TextField>
        </div>

        <TextField
          as="textarea"
          id="description"
          label="Description"
          rows={4}
          placeholder="Describe suspicious indicators (e.g., fee demand, cloned offer template, mismatched corporate email)…"
          value={form.description}
          onChange={handleFieldChange('description')}
          error={errors.description}
        />

        {/* Supporting evidence upload */}
        <div>
          <p id={EVIDENCE_LABEL_ID} className="mb-1 block text-xs font-medium text-gray-700">
            Supporting Evidence Upload (PDF, PNG, JPG · Max {MAX_EVIDENCE_SIZE_MB} MB each)
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={FILE_INPUT_ACCEPT}
            onChange={(e) => handleFilesSelected(e.target.files)}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
          <div
            onClick={openFilePicker}
            role="button"
            tabIndex={0}
            aria-labelledby={EVIDENCE_LABEL_ID}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openFilePicker();
              }
            }}
            className="cursor-pointer rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50/70 p-5 text-center transition-colors hover:border-navy-400 hover:bg-navy-50/30"
          >
            <Upload className="mx-auto h-6 w-6 text-navy-600" />
            <p className="mt-2 text-xs font-semibold text-navy-900">
              Click to attach screenshots, payment receipts, or PDF offers
            </p>
            <p className="mt-0.5 text-[11px] text-gray-400">
              Encrypted before upload to Python Flask evidence storage
            </p>
          </div>

          {fileError && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-danger-600">
              {fileError}
            </p>
          )}

          <EvidenceFileList
            files={evidenceFiles}
            onPreview={setPreviewItem}
            onRemove={removeEvidence}
          />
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

      {previewItem && (
        <EvidencePreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />
      )}
    </Card>
  );
}
