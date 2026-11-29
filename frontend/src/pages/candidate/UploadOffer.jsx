import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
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
import OfferVerificationCard from '../../components/verification/OfferVerificationCard';
import DuplicateDetectionPanel from '../../components/verification/DuplicateDetectionPanel';
import { useAuth } from '../../context/AuthContext';
import { useCandidate } from '../../context/CandidateContext';
import { computeFileSha256, VERIFICATION_SAMPLE_RECORDS } from '../../services/verification';
import { fetchOfferDuplicates } from '../../services/candidate';

const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const UPLOAD_STAGES = [
  { threshold: 35, label: 'Validating PDF & computing client SHA-256 fingerprint' },
  { threshold: 70, label: 'Packaging extracted fields & privacy metadata' },
  { threshold: 100, label: 'Queuing submission for Python Flask verification API' },
];

const getTodayDateString = () => new Date().toISOString().slice(0, 10);

export default function UploadOffer() {
  const { user } = useAuth();
  const { addOffer } = useCandidate();
  const fileInputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [computedHash, setComputedHash] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState('');

  const [form, setForm] = useState(() => ({
    candidateName: user?.name || 'Priya Sharma',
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

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const validateAndSetFile = async (candidateFile) => {
    setFileError('');
    setVerificationResult(null);
    setSelectedSampleId('');

    if (!candidateFile) return;

    const isPdfMime = candidateFile.type === 'application/pdf';
    const isPdfExt = candidateFile.name.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !isPdfExt) {
      setFileError('Invalid file format. Only PDF (.pdf) offer letters are accepted.');
      return;
    }

    if (candidateFile.size === 0) {
      setFileError('The selected PDF file appears to be empty.');
      return;
    }

    if (candidateFile.size > MAX_SIZE_BYTES) {
      setFileError('File size exceeds the 10 MB limit. Please upload a smaller PDF.');
      return;
    }

    setFile(candidateFile);
    setPreviewUrl(URL.createObjectURL(candidateFile));
    const sha = await computeFileSha256(candidateFile);
    setComputedHash(sha);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0];
    validateAndSetFile(dropped);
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

  const clearFile = () => {
    setFile(null);
    setPreviewUrl('');
    setComputedHash('');
    setFileError('');
    setProgress(0);
    setVerificationResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validateForm = () => {
    const errs = {};
    if (!file) setFileError('Please select a PDF offer letter to upload.');
    if (!form.candidateName.trim()) errs.candidateName = 'Candidate name is required';
    if (!form.companyName.trim()) errs.companyName = 'Company name is required';
    if (!form.jobRole.trim()) errs.jobRole = 'Job role is required';
    // CTC is intentionally not required: compensation is never accepted from the
    // uploader (the backend rejects client-supplied salary) and stays private.
    if (!form.issueDate) errs.issueDate = 'Issue date is required';
    setFormErrors(errs);
    return !!file && Object.keys(errs).length === 0;
  };

  const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setUploading(true);
    setProgress(15);
    setFileError('');
    setVerificationResult(null);

    const steps = [35, 70, 100];
    for (const value of steps) {
      await new Promise((r) => setTimeout(r, 240));
      setProgress(value);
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
      setFileError(
        err?.message || 'Upload failed. Please try again or contact support.',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSelectSample = (sample) => {
    setSelectedSampleId(sample.id);
    setVerificationResult(sample);
  };

  const activeStage =
    UPLOAD_STAGES.find((s) => progress <= s.threshold)?.label || UPLOAD_STAGES[2].label;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Offer Verification &amp; Upload</h1>
          <p className="mt-1 text-sm text-gray-500">
            Upload your offer letter PDF to prepare extracted fields and SHA-256 duplicate checks for the Python Flask backend.
          </p>
        </div>
        <Badge color="navy" size="md">
          <Lock className="h-3.5 w-3.5" />
          Privacy Protected · Pending Backend Scan
        </Badge>
      </div>

      {/* Main 2-column layout: Upload & Extracted Info Form | PDF Preview */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <Card>
            <Card.Header>
              <div>
                <Card.Title>1. Select Offer Letter (PDF)</Card.Title>
                <Card.Description>
                  Drag and drop or browse from your device (Max 10 MB)
                </Card.Description>
              </div>
            </Card.Header>

            {/* Dropzone */}
            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onClick={() => !uploading && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`group cursor-pointer rounded-2xl border-2 border-dashed p-7 text-center transition-all ${
                dragActive
                  ? 'border-accent-500 bg-accent-50/60'
                  : file
                    ? 'border-success-500/50 bg-success-50/40'
                    : 'border-gray-300 bg-gray-50/60 hover:border-navy-400 hover:bg-navy-50/30'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => validateAndSetFile(e.target.files?.[0])}
                className="hidden"
              />

              {!file ? (
                <div className="flex flex-col items-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-100 text-navy-700 transition-transform group-hover:scale-105">
                    <Upload className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-navy-900">
                    Click to upload or drag &amp; drop PDF
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    PDF documents only · Up to 10 MB
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 text-left">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900">
                        {file.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatBytes(file.size)} · SHA-256 ready
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      clearFile();
                    }}
                    disabled={uploading}
                    aria-label="Remove file"
                    className="rounded-lg p-1.5 text-gray-400 hover:bg-white hover:text-danger-600 disabled:opacity-40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {computedHash && (
              <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-navy-900">Client SHA-256 Digest</p>
                <p className="mt-0.5 break-all font-mono text-[11px] text-gray-600">
                  {computedHash}
                </p>
              </div>
            )}

            {fileError && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs font-medium text-danger-600">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {fileError}
              </div>
            )}

            {/* Offer Details Form */}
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
                <div>
                  <label htmlFor="candidateName" className="mb-1 block text-xs font-medium text-gray-700">
                    Candidate Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      id="candidateName"
                      type="text"
                      value={form.candidateName}
                      onChange={(e) => {
                        setForm((p) => ({ ...p, candidateName: e.target.value }));
                        if (formErrors.candidateName) setFormErrors((p) => ({ ...p, candidateName: '' }));
                      }}
                      className={`w-full rounded-xl border bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                        formErrors.candidateName ? 'border-danger-400' : 'border-gray-300'
                      }`}
                    />
                  </div>
                  {formErrors.candidateName && (
                    <p className="mt-1 text-xs text-danger-500">{formErrors.candidateName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="companyName" className="mb-1 block text-xs font-medium text-gray-700">
                    Company Name
                  </label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      id="companyName"
                      type="text"
                      placeholder="e.g. TechCorp India Pvt Ltd"
                      value={form.companyName}
                      onChange={(e) => {
                        setForm((p) => ({ ...p, companyName: e.target.value }));
                        if (formErrors.companyName) setFormErrors((p) => ({ ...p, companyName: '' }));
                      }}
                      className={`w-full rounded-xl border bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                        formErrors.companyName ? 'border-danger-400' : 'border-gray-300'
                      }`}
                    />
                  </div>
                  {formErrors.companyName && (
                    <p className="mt-1 text-xs text-danger-500">{formErrors.companyName}</p>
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
                      placeholder="e.g. Software Engineer"
                      value={form.jobRole}
                      onChange={(e) => {
                        setForm((p) => ({ ...p, jobRole: e.target.value }));
                        if (formErrors.jobRole) setFormErrors((p) => ({ ...p, jobRole: '' }));
                      }}
                      className={`w-full rounded-xl border bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                        formErrors.jobRole ? 'border-danger-400' : 'border-gray-300'
                      }`}
                    />
                  </div>
                  {formErrors.jobRole && (
                    <p className="mt-1 text-xs text-danger-500">{formErrors.jobRole}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="ctc" className="mb-1 flex items-center justify-between text-xs font-medium text-gray-700">
                    <span>CTC</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-navy-600">
                      <Lock className="h-3 w-3" /> Private
                    </span>
                  </label>
                  <div className="relative">
                    <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      id="ctc"
                      type="text"
                      placeholder="e.g. ₹22,00,000"
                      value={form.ctc}
                      onChange={(e) => {
                        setForm((p) => ({ ...p, ctc: e.target.value }));
                        if (formErrors.ctc) setFormErrors((p) => ({ ...p, ctc: '' }));
                      }}
                      className={`w-full rounded-xl border bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                        formErrors.ctc ? 'border-danger-400' : 'border-gray-300'
                      }`}
                    />
                  </div>
                  {formErrors.ctc && (
                    <p className="mt-1 text-xs text-danger-500">{formErrors.ctc}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="offerId" className="mb-1 block text-xs font-medium text-gray-700">
                    Offer ID (Optional)
                  </label>
                  <div className="relative">
                    <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      id="offerId"
                      type="text"
                      placeholder="Auto-assigned if blank"
                      value={form.offerId}
                      onChange={(e) => setForm((p) => ({ ...p, offerId: e.target.value }))}
                      className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="issueDate" className="mb-1 block text-xs font-medium text-gray-700">
                    Issue Date
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      id="issueDate"
                      type="date"
                      value={form.issueDate}
                      onChange={(e) => {
                        setForm((p) => ({ ...p, issueDate: e.target.value }));
                        if (formErrors.issueDate) setFormErrors((p) => ({ ...p, issueDate: '' }));
                      }}
                      className={`w-full rounded-xl border bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-navy-100 ${
                        formErrors.issueDate ? 'border-danger-400' : 'border-gray-300'
                      }`}
                    />
                  </div>
                  {formErrors.issueDate && (
                    <p className="mt-1 text-xs text-danger-500">{formErrors.issueDate}</p>
                  )}
                </div>
              </div>

              {(uploading || progress > 0) && (
                <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-navy-900">
                    <span className="inline-flex items-center gap-1.5">
                      {uploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-navy-700" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-success-600" />
                      )}
                      {uploading ? activeStage : 'Queued for Python Flask verification (Pending)'}
                    </span>
                    <span>{progress}%</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-navy-700 to-accent-500 transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                {file && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={clearFile}
                    disabled={uploading}
                  >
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

        {/* Right: Document Preview */}
        <div className="lg:col-span-6">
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

            {previewUrl ? (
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
        </div>
      </div>

      {/* Verification & Duplicate Detection Inspection Output (Modules 1 & 2) */}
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
            <Link to="/candidate/offers">
              <Button variant="ghost" size="sm" iconRight={ArrowRight}>
                My Offers
              </Button>
            </Link>
          </div>
        </div>

        {verificationResult ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <OfferVerificationCard
              record={verificationResult}
              ctcVisibility="owner"
              subtitle={
                selectedSampleId
                  ? 'Sample backend contract response (read-only preview)'
                  : 'Submitted payload awaiting Python Flask backend confirmation'
              }
            />
            <DuplicateDetectionPanel
              duplicateDetection={verificationResult.duplicateDetection}
              subtitle={
                selectedSampleId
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
