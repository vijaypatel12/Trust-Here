import { useState } from 'react';
import {
  Fingerprint,
  Copy,
  Check,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSearch,
} from 'lucide-react';
import Card from '../Card';
import Badge from '../Badge';

const matchBadgeColor = {
  'No Match Found': 'success',
  'Exact Hash Duplicate': 'danger',
  'Suspected Template Clone': 'danger',
  'Pending Backend Scan': 'warning',
};

export default function DuplicateDetectionPanel({
  duplicateDetection,
  title = 'Duplicate Detection Result',
  subtitle = 'Cryptographic document hash and registry cross-reference checks',
}) {
  const [copied, setCopied] = useState(false);

  if (!duplicateDetection) return null;

  const {
    documentHash = 'Pending SHA-256 computation',
    matchStatus = 'Pending Backend Scan',
    matchingDocumentRef = null,
    suspiciousIndicators = [],
  } = duplicateDetection;

  const handleCopyHash = async () => {
    try {
      await navigator.clipboard.writeText(documentHash);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Card>
      <Card.Header>
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
            <Fingerprint className="h-5 w-5" />
          </div>
          <div>
            <Card.Title>{title}</Card.Title>
            <Card.Description>{subtitle}</Card.Description>
          </div>
        </div>
        <Badge color={matchBadgeColor[matchStatus] || 'gray'} dot size="sm">
          {matchStatus}
        </Badge>
      </Card.Header>

      <div className="space-y-4">
        {/* Document Hash */}
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Document Hash (SHA-256)
            </span>
            <button
              type="button"
              onClick={handleCopyHash}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-navy-700 border border-gray-200 hover:bg-gray-100"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-success-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy Hash
                </>
              )}
            </button>
          </div>
          <p className="mt-1.5 break-all font-mono text-xs text-navy-900">
            {documentHash}
          </p>
        </div>

        {/* Duplicate Match Status + Matching Document Reference */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-gray-100 bg-gray-50/80 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Duplicate Match Status
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              {matchStatus === 'No Match Found' ? (
                <CheckCircle2 className="h-4 w-4 text-success-600 shrink-0" />
              ) : matchStatus === 'Pending Backend Scan' ? (
                <Clock className="h-4 w-4 text-warning-600 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-danger-600 shrink-0" />
              )}
              <span className="text-sm font-semibold text-navy-900">{matchStatus}</span>
            </div>
          </div>

          <div className="rounded-xl border border-gray-100 bg-gray-50/80 p-3.5">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              <FileSearch className="h-3.5 w-3.5 text-navy-600" />
              Matching Document Reference
            </p>
            <p className="mt-1.5 font-mono text-xs font-semibold text-navy-900">
              {matchingDocumentRef || 'None (No duplicate match referenced)'}
            </p>
          </div>
        </div>

        {/* Suspicious Indicators */}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
            Suspicious Indicators ({suspiciousIndicators.length})
          </p>
          {suspiciousIndicators.length === 0 ? (
            <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-xs text-gray-600">
              {matchStatus === 'Pending Backend Scan'
                ? 'Backend duplicate & anomaly check is queued for Python Flask processing.'
                : 'No suspicious duplicate or tampering indicators reported for this document.'}
            </div>
          ) : (
            <ul className="space-y-2">
              {suspiciousIndicators.map((indicator) => (
                <li
                  key={indicator}
                  className="flex items-start gap-2.5 rounded-xl border border-danger-100 bg-danger-50/60 px-3.5 py-2.5 text-xs text-danger-600"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="font-medium">{indicator}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
