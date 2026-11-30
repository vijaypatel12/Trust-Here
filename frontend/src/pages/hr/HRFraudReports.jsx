import { useState } from 'react';
import { AlertTriangle, Send, Loader2 } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import PageHeader from '../../components/common/PageHeader';
import SuccessBanner from '../../components/common/SuccessBanner';
import TextField from '../../components/common/TextField';
import { useHR } from '../../context/HRContext';
import { formatDate } from '../../utils/helpers';

const SEVERITY_OPTIONS = ['High', 'Medium', 'Low'];

/** Minimum number of characters required in the alert details. */
const MIN_DETAILS_LENGTH = 15;

const EMPTY_FORM = Object.freeze({
  title: '',
  companyClaimed: '',
  severity: SEVERITY_OPTIONS[0],
  details: '',
});

/**
 * Validates the escalation form.
 *
 * @param {{title: string, companyClaimed: string, details: string}} form - Current form values.
 * @returns {Record<string, string>} Error messages keyed by field; empty when valid.
 */
function validateAlertForm(form) {
  const errors = {};
  if (!form.title.trim()) errors.title = 'Alert title is required';
  if (!form.companyClaimed.trim()) {
    errors.companyClaimed = 'Impersonated entity or domain is required';
  }
  if (form.details.trim().length < MIN_DETAILS_LENGTH) {
    errors.details = `Please describe the threat in at least ${MIN_DETAILS_LENGTH} characters`;
  }
  return errors;
}

/**
 * Card describing one active fraud alert.
 *
 * @param {object} props
 * @param {object} props.alert - Fraud alert record.
 */
function FraudAlertCard({ alert }) {
  return (
    <Card hover>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-50 text-danger-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-navy-900">{alert.title}</h3>
              <Badge color={alert.severity === 'High' ? 'danger' : 'warning'} size="sm">
                {alert.severity}
              </Badge>
            </div>
            <p className="mt-1 text-xs font-medium text-gray-600">
              Entity / Domain: {alert.companyClaimed}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-gray-600">{alert.details}</p>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-gray-400">
              <span className="font-mono">{alert.id}</span>
              <span>Affected: {alert.candidateAffected}</span>
              <span>Detected {formatDate(alert.detectedAt)}</span>
            </div>
          </div>
        </div>
        <Badge color="navy" size="sm">{alert.status}</Badge>
      </div>
    </Card>
  );
}

/**
 * HR fraud desk: lists impersonation alerts affecting the organization and
 * provides a form to escalate a new alert to Trust & Safety.
 */
export default function HRFraudReports() {
  const { fraudAlerts, addFraudAlert } = useHR();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const handleFieldChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccessMsg('');

    const validationErrors = validateAlertForm(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setSubmitting(true);
    try {
      const created = await addFraudAlert({
        title: form.title.trim(),
        companyClaimed: form.companyClaimed.trim(),
        candidateAffected: 'Reported by HR',
        severity: form.severity,
        details: form.details.trim(),
      });
      setSuccessMsg(`Fraud alert ${created.id} logged and shared with Trust & Safety.`);
      setForm(EMPTY_FORM);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fraud Reports"
        description="Monitor impersonation alerts affecting your organization and escalate suspicious recruitment templates."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {fraudAlerts.map((alert) => (
            <FraudAlertCard key={alert.id} alert={alert} />
          ))}
        </div>

        {/* Escalate new alert */}
        <Card className="lg:col-span-5">
          <Card.Header>
            <div>
              <Card.Title>Escalate Fraud Alert</Card.Title>
              <Card.Description>Notify OfferTrust AI &amp; Admin review team</Card.Description>
            </div>
          </Card.Header>

          <SuccessBanner size="sm" className="mb-4">
            {successMsg}
          </SuccessBanner>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <TextField
              label="Alert Title"
              type="text"
              placeholder="e.g. Forged Offer Template Circulating"
              value={form.title}
              onChange={handleFieldChange('title')}
              error={errors.title}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Domain / Sender"
                type="text"
                placeholder="e.g. jobs-techcorp[.]co"
                value={form.companyClaimed}
                onChange={handleFieldChange('companyClaimed')}
                error={errors.companyClaimed}
              />

              <TextField
                as="select"
                label="Severity"
                value={form.severity}
                onChange={handleFieldChange('severity')}
              >
                {SEVERITY_OPTIONS.map((severity) => (
                  <option key={severity} value={severity}>
                    {severity}
                  </option>
                ))}
              </TextField>
            </div>

            <TextField
              as="textarea"
              label="Details"
              rows={4}
              placeholder="Describe impersonation signs, offer IDs, or candidate reports…"
              value={form.details}
              onChange={handleFieldChange('details')}
              error={errors.details}
            />

            <Button
              type="submit"
              variant="danger"
              className="w-full"
              disabled={submitting}
              icon={submitting ? Loader2 : Send}
            >
              {submitting ? 'Submitting…' : 'Log Fraud Alert'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
