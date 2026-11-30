import { useState, useRef, useEffect } from 'react';
import {
  Upload,
  FileText,
  X,
  CheckCircle2,
  AlertCircle,
  Lock,
  ShieldCheck,
  Loader2,
  ArrowRight,
  Building2,
  Briefcase,
  IndianRupee,
  User,
  Hash,
  Calendar,
} from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import PageHeader from '../../components/common/PageHeader';
import TextField from '../../components/common/TextField';
import formatBytes, { megabytesToBytes } from '../../components/common/formatBytes';
import { hasErrors } from '../../components/common/validation';
import OfferVerificationCard from '../../components/verification/OfferVerificationCard';
import DuplicateDetectionPanel from '../../components/verification/DuplicateDetectionPanel';
import { useAuth } from '../../context/AuthContext';
import { useCandidate } from '../../context/CandidateContext';
import { computeFileSha256, VERIFICATION_SAMPLE_RECORDS } from '../../services/verification';
import { fetchOfferDuplicates } from '../../services/candidate';

const MAX_SIZE_MB = 10;
const MAX_SIZE_BYTES = megabytesToBytes(MAX_SIZE_MB);
const PDF_MIME_TYPE = 'application/pdf';
const PDF_EXTENSION = '.pdf';

/** Progress shown as soon as a submission starts, before the first stage completes. */
const INITIAL_PROGRESS = 15;
/** Pause between simulated progress stages, in milliseconds. */
const STAGE_DELAY_MS = 240;

/** Submission stages: each label is shown until progress passes its threshold (percent). */
const UPLOAD_STAGES = [
  { threshold: 35, label: 'Validating PDF & computing client SHA-256 fingerprint' },
  { threshold: 70, label: 'Packaging extracted fields & privacy metadata' },
  { threshold: 100, label: 'Queuing submission for Python Flask verification API' },
];

const DEMO_CANDIDATE_NAME = 'Priya Sharma';

const getTodayDateString = () => new Date().toISOString().slice(0, 10);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Checks a selected file against the offer upload rules.
 *
 * @param {File} file - File chosen or dropped by the user.
 * @returns {string} An error message, or an empty string when the file is acceptable.
 */
function getOfferFileError(file) {
  const isPdf = file.type === PDF_MIME_TYPE || file.name.toLowerCase().endsWith(PDF_EXTENSION);
  if (!isPdf) return 'Invalid file format. Only PDF (.pdf) offer letters are accepted.';
  if (file.size === 0) return 'The selected PDF file appears to be empty.';
  if (file.size > MAX_SIZE_BYTES) {
    return `File size exceeds the ${MAX_SIZE_MB} MB limit. Please upload a smaller PDF.`;
  }
  return '';
}

/**
 * Validates the declared offer fields. CTC is intentionally not required:
 * compensation is never accepted from the uploader (the backend rejects
 * client-supplied salary) and stays private.
 *
 * @param {object} form - Current form values.
 * @returns {Record<string, string>} Error messages keyed by field; empty when valid.
 */
function validateOfferDetails(form) {
  const errors = {};
  if (!form.candidateName.trim()) errors.candidateName = 'Candidate name is required';
  if (!form.companyName.trim()) errors.companyName = 'Company name is required';
  if (!form.jobRole.trim()) errors.jobRole = 'Job role is required';
  if (!form.issueDate) errors.issueDate = 'Issue date is required';
  return errors;
}

/**
 * Returns the label of the stage a given progress value falls in.
 *
 * @param {number} progress - Progress percentage (0–100).
 * @returns {string} Stage label.
 */
function getStageLabel(progress) {
  const stage = UPLOAD_STAGES.find(({ threshold }) => progress <= threshold);
  return (stage || UPLOAD_STAGES[UPLOAD_STAGES.length - 1]).label;
}

/**
 * Picks the dropzone colour scheme for its current state.
 *
 * @param {boolean} dragActive - Whether a file is being dragged over the zone.
 * @param {boolean} hasFile - Whether a file has been selected.
 * @returns {string} Tailwind classes.
 */
function getDropzoneStateClass(dragActive, hasFile) {
  if (dragActive) return 'border-accent-500 bg-accent-50/60';
  if (hasFile) return 'border-success-500/50 bg-success-50/40';
  return 'border-gray-300 bg-gray-50/60 hover:border-navy-400 hover:bg-navy-50/30';
}

/**
 * Click / keyboard / drag-and-drop target for choosing the offer PDF. Shows
 * the selected file with a remove button once one is chosen.
 *
 * @param {object} props
 * @param {File|null} props.file - Currently selected file.
 * @param {boolean} props.disabled - Blocks picking or removing a file (while uploading).
 * @param {(file: File|undefined) => void} props.onFileSelected - Called with the chosen or dropped file.
 * @param {() => void} props.onClear - Removes the selected file.
 * @param {import('react').RefObject<HTMLInputElement>} props.inputRef - Ref to the hidden file input.
 */
function OfferDropzone({ file, disabled, onFileSelected, onClear, inputRef }) {
  const [dragActive, setDragActive] = useState(false);

  const openFilePicker = () => {
    if (!disabled) inputRef.current?.click();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    onFileSelected(e.dataTransfer.files?.[0]);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dragActive) setDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const handleKeyDown = (e) => {
    // Ignore keys pressed on the nested "Remove file" button.
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openFilePicker();
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={`${PDF_EXTENSION},${PDF_MIME_TYPE}`}
        onChange={(e) => onFileSelected(e.target.files?.[0])}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
      />
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={openFilePicker}
        role="button"
        tabIndex={0}
        aria-label={file ? `Selected file ${file.name}. Choose a different PDF` : undefined}
        onKeyDown={handleKeyDown}
        className={`group cursor-pointer rounded-2xl border-2 border-dashed p-7 text-center transition-all ${getDropzoneStateClass(
          dragActive,
          Boolean(file),
        )}`}
      >
        {file ? (
          <div className="flex items-center justify-between gap-3 text-left">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-navy-900">{file.name}</p>
                <p className="text-xs text-gray-500">{formatBytes(file.size)} · SHA-256 ready</p>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              disabled={disabled}
              aria-label="Remove file"
              className="rounded-lg p-1.5 text-gray-400 hover:bg-white hover:text-danger-600 disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-100 text-navy-700 transition-transform group-hover:scale-105">
              <Upload className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-navy-900">
              Click to upload or drag &amp; drop PDF
            </p>
            <p className="mt-1 text-xs text-gray-500">
              PDF documents only · Up to {MAX_SIZE_MB} MB
            </p>
          </div>
        )}
      </div>
    </>
  );
}

/**
 * Progress indicator for the submission pipeline.
 *
 * @param {object} props
 * @param {boolean} props.uploading - Whether the submission is in flight.
 * @param {number} props.progress - Progress percentage (0–100).
 */
function UploadProgress({ uploading, progress }) {
  const statusText = uploading
    ? getStageLabel(progress)
    : 'Queued for Python Flask verification (Pending)';

  return (
    <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-4">
      <div className="flex items-center justify-between text-xs font-semibold text-navy-900">
        <span className="inline-flex items-center gap-1.5" role="status">
          {uploading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-navy-700" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-success-600" />
          )}
          {statusText}
        </span>
        <span>{progress}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Upload progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-200"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-navy-700 to-accent-500 transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Local preview of the selected PDF, or a placeholder when none is selected.
 *
 * @param {object} props
 * @param {File|null} props.file - Selected file.
 * @param {string} props.previewUrl - Object URL for the selected file, or an empty string.
 */
function DocumentPreview({ file, previewUrl }) {
  return (
    <Card className="flex h-full min-h-[520px] flex-col">
      <Card.Header>
        <div>
          <Card.Title>Document Preview</Card.Title>
          <Card.Description>
            {file ? file.name : 'Select a PDF on the left to preview before submitting'}
          </Card.Description>
        </div>
        {file && <Badge color="navy" size="sm">PDF Ready</Badge>}
      </Card.Header>

      {previewUrl && file ? (
        <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
          <iframe
            title="Offer Letter PDF Preview"
            src={previewUrl}
            className="h-[460px] w-full flex-1 bg-white"
          />
          <div className="flex items-center justify-between border-t border-gray-200 bg-white px-4 py-2.5 text-xs text-gray-500">
            <span>{file.name}</span>
            <span>{formatBytes(file.size)}</span>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-8 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-card">
            <FileText className="h-7 w-7 text-gray-300" />
          </div>
          <p className="text-sm font-medium text-gray-600">No document selected</p>
          <p className="mt-1 max-w-xs text-xs text-gray-400">
            Drop or choose a PDF offer letter to preview it locally and compute its SHA-256 fingerprint.
          </p>
        </div>
      )}
    </Card>
  );
}

/**
 * Candidate offer upload page: pick a PDF, declare the offer details, submit
 * it to the verification queue, then inspect the verification and
 * duplicate-detection output (or one of the sample backend responses).
 */
export default function UploadOffer() {
  const { user } = useAuth();
  const { addOffer } = useCandidate();
  const fileInputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [computedHash, setComputedHash] = useState('');
  const [fileError, setFileError] = useState('');

  const [form, setForm] = useState(() => ({
    candidateName: user?.name || DEMO_CANDIDATE_NAME,
    companyName: '',
    jobRole: '',
    ctc: '',
    offerId: '',
    issueDate: getTodayDateString(),
  }));
  const [formErrors, setFormErrors] = useState({});

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [verificationResult, setVerificationResult] = useState(null);
  const [selectedSampleId, setSelectedSampleId] = useState('');

  // Release the previous preview object URL whenever it is replaced or the page unmounts.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFieldChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (formErrors[field]) setFormErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleFileSelected = async (candidateFile) => {
    setFileError('');
    setVerificationResult(null);
    setSelectedSampleId('');

    if (!candidateFile) return;

    const error = getOfferFileError(candidateFile);
    if (error) {
      setFileError(error);
      return;
    }

    setFile(candidateFile);
    setPreviewUrl(URL.createObjectURL(candidateFile));
    setComputedHash(await computeFileSha256(candidateFile));
  };

  const clearFile = () => {
    setFile(null);
    setPreviewUrl('');
    setComputedHash('');
    setFileError('');
    setProgress(0);
    setVerificationResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validateSubmission = () => {
    if (!file) setFileError('Please select a PDF offer letter to upload.');
    const errors = validateOfferDetails(form);
    setFormErrors(errors);
    return Boolean(file) && !hasErrors(errors);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!validateSubmission()) return;

    setUploading(true);
    setProgress(INITIAL_PROGRESS);
    setFileError('');
    setVerificationResult(null);

    for (const { threshold } of UPLOAD_STAGES) {
      await wait(STAGE_DELAY_MS);
      setProgress(threshold);
    }

    try {
      // Send only the trusted multipart fields. The backend derives the id,
      // SHA-256 hash and initial verification status, and rejects any attempt
      // to submit company/salary/status as untrusted client input.
      const saved = await addOffer({
        file,
        role_title: form.jobRole.trim(),
        issued_on: form.issueDate || undefined,
        declared_company_name: form.companyName.trim(),
        declared_candidate_name: form.candidateName.trim(),
      });

      // Pull the authoritative duplicate-detection result for the new upload.
      let record = saved;
      try {
        const duplicateDetection = await fetchOfferDuplicates(saved.id);
        if (duplicateDetection) record = { ...saved, duplicateDetection };
      } catch {
        // Duplicate lookup is best-effort; the upload itself already succeeded.
      }

      setVerificationResult(record);
      setSelectedSampleId('');
    } catch (err) {
      setFileError(err?.message || 'Upload failed. Please try again or contact support.');
    } finally {
      setUploading(false);
    }
  };

  const handleSelectSample = (sample) => {
    setSelectedSampleId(sample.id);
    setVerificationResult(sample);
  };

  const isSamplePreview = Boolean(selectedSampleId);

  return (
    <div className="space-y-6">
      <PageHeader
        gap="gap-2"
        title="Offer Verification & Upload"
        description="Upload your offer letter PDF to prepare extracted fields and SHA-256 duplicate checks for the Python Flask backend."
        actions={
          <Badge color="navy" size="md">
            <Lock className="h-3.5 w-3.5" />
            Privacy Protected · Pending Backend Scan
          </Badge>
        }
      />

      {/* Two columns: upload & declared details | PDF preview */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <Card>
            <Card.Header>
              <div>
                <Card.Title>1. Select Offer Letter (PDF)</Card.Title>
                <Card.Description>
                  Drag and drop or browse from your device (Max {MAX_SIZE_MB} MB)
                </Card.Description>
              </div>
            </Card.Header>

            <OfferDropzone
              file={file}
              disabled={uploading}
              onFileSelected={handleFileSelected}
              onClear={clearFile}
              inputRef={fileInputRef}
            />

            {computedHash && (
              <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-navy-900">Client SHA-256 Digest</p>
                <p className="mt-0.5 break-all font-mono text-[11px] text-gray-600">
                  {computedHash}
                </p>
              </div>
            )}

            {fileError && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs font-medium text-danger-600"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {fileError}
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="mt-6 space-y-4" noValidate>
              <div className="border-t border-gray-100 pt-5">
                <h4 className="text-sm font-semibold text-navy-900">
                  2. Extracted / Declared Offer Information
                </h4>
                <p className="text-xs text-gray-500">
                  Frontend submits these fields as Pending until verified by the Flask backend.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="candidateName"
                  label="Candidate Name"
                  icon={User}
                  type="text"
                  value={form.candidateName}
                  onChange={handleFieldChange('candidateName')}
                  error={formErrors.candidateName}
                />
                <TextField
                  id="companyName"
                  label="Company Name"
                  icon={Building2}
                  type="text"
                  placeholder="e.g. TechCorp India Pvt Ltd"
                  value={form.companyName}
                  onChange={handleFieldChange('companyName')}
                  error={formErrors.companyName}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="jobRole"
                  label="Job Role"
                  icon={Briefcase}
                  type="text"
                  placeholder="e.g. Software Engineer"
                  value={form.jobRole}
                  onChange={handleFieldChange('jobRole')}
                  error={formErrors.jobRole}
                />
                <TextField
                  id="ctc"
                  label="CTC"
                  labelAside={
                    <span className="inline-flex items-center gap-1 text-[11px] text-navy-600">
                      <Lock className="h-3 w-3" /> Private
                    </span>
                  }
                  icon={IndianRupee}
                  type="text"
                  placeholder="e.g. ₹22,00,000"
                  value={form.ctc}
                  onChange={handleFieldChange('ctc')}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="offerId"
                  label="Offer ID (Optional)"
                  icon={Hash}
                  type="text"
                  placeholder="Auto-assigned if blank"
                  value={form.offerId}
                  onChange={handleFieldChange('offerId')}
                />
                <TextField
                  id="issueDate"
                  label="Issue Date"
                  icon={Calendar}
                  type="date"
                  value={form.issueDate}
                  onChange={handleFieldChange('issueDate')}
                  error={formErrors.issueDate}
                />
              </div>

              {(uploading || progress > 0) && (
                <UploadProgress uploading={uploading} progress={progress} />
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                {file && (
                  <Button type="button" variant="outline" onClick={clearFile} disabled={uploading}>
                    Reset
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  disabled={uploading}
                  icon={uploading ? Loader2 : ShieldCheck}
                >
                  {uploading ? 'Submitting…' : 'Submit to Verification Queue'}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-6">
          <DocumentPreview file={file} previewUrl={previewUrl} />
        </div>
      </div>

      {/* Verification & duplicate detection output (Modules 1 & 2) */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-navy-900">
              Verification &amp; Duplicate Detection Output
            </h2>
            <p className="text-xs text-gray-500">
              Inspect your latest submission or preview Flask API verification states (Verified, Pending, Rejected, Expired).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {VERIFICATION_SAMPLE_RECORDS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                aria-pressed={selectedSampleId === sample.id}
                onClick={() => handleSelectSample(sample)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selectedSampleId === sample.id
                    ? 'bg-navy-700 text-white'
                    : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                }`}
              >
                Sample: {sample.status}
              </button>
            ))}
            <Button to="/candidate/offers" variant="ghost" size="sm" iconRight={ArrowRight}>
              My Offers
            </Button>
          </div>
        </div>

        {verificationResult ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <OfferVerificationCard
              record={verificationResult}
              ctcVisibility="owner"
              subtitle={
                isSamplePreview
                  ? 'Sample backend contract response (read-only preview)'
                  : 'Submitted payload awaiting Python Flask backend confirmation'
              }
            />
            <DuplicateDetectionPanel
              duplicateDetection={verificationResult.duplicateDetection}
              subtitle={
                isSamplePreview
                  ? 'Backend hash & duplicate reference check'
                  : 'Client SHA-256 queued for Flask duplicate registry lookup'
              }
            />
          </div>
        ) : (
          <Card className="border-dashed bg-gray-50/60 py-8 text-center">
            <p className="text-sm font-medium text-gray-600">
              Submit an offer PDF above or select a sample status pill above to inspect Verification &amp; Duplicate Detection output.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
