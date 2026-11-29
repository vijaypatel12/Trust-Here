import { useState } from 'react';
import { AlertTriangle, Send, CheckCircle2, Loader2 } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import { useHR } from '../../context/HRContext';
import { formatDate } from '../../utils/helpers';

export default function HRFraudReports() {
  const { fraudAlerts, addFraudAlert } = useHR();
  const [form, setForm] = useState({
    title: '',
    companyClaimed: '',
    severity: 'High',
    details: '',
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const validate = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Alert title is required';
    if (!form.companyClaimed.trim()) errs.companyClaimed = 'Impersonated entity or domain is required';
    if (!form.details.trim() || form.details.trim().length < 15) {
      errs.details = 'Please describe the threat in at least 15 characters';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccessMsg('');
    if (!validate()) return;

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
      setForm({ title: '', companyClaimed: '', severity: 'High', details: '' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Fraud Reports</h1>
        <p className="mt-1 text-sm text-gray-500">
          Monitor impersonation alerts affecting your organization and escalate suspicious recruitment templates.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Active Alerts */}
        <div className="space-y-4 lg:col-span-7">
          {fraudAlerts.map((alert) => (
            <Card key={alert.id} hover>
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
          ))}
        </div>

        {/* Escalate New Alert */}
        <Card className="lg:col-span-5">
          <Card.Header>
            <div>
              <Card.Title>Escalate Fraud Alert</Card.Title>
              <Card.Description>Notify OfferTrust AI &amp; Admin review team</Card.Description>
            </div>
          </Card.Header>

          {successMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 p-3 text-xs font-medium text-success-600">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Alert Title</label>
              <input
                type="text"
                placeholder="e.g. Forged Offer Template Circulating"
                value={form.title}
                onChange={(e) => {
                  setForm((p) => ({ ...p, title: e.target.value }));
                  if (errors.title) setErrors((p) => ({ ...p, title: '' }));
                }}
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
              />
              {errors.title && <p className="mt-1 text-xs text-danger-500">{errors.title}</p>}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">
                  Domain / Sender
                </label>
                <input
                  type="text"
                  placeholder="e.g. jobs-techcorp[.]co"
                  value={form.companyClaimed}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, companyClaimed: e.target.value }));
                    if (errors.companyClaimed) setErrors((p) => ({ ...p, companyClaimed: '' }));
                  }}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
                />
                {errors.companyClaimed && (
                  <p className="mt-1 text-xs text-danger-500">{errors.companyClaimed}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">Severity</label>
                <select
                  value={form.severity}
                  onChange={(e) => setForm((p) => ({ ...p, severity: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Details</label>
              <textarea
                rows={4}
                placeholder="Describe impersonation signs, offer IDs, or candidate reports…"
                value={form.details}
                onChange={(e) => {
                  setForm((p) => ({ ...p, details: e.target.value }));
                  if (errors.details) setErrors((p) => ({ ...p, details: '' }));
                }}
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
              />
              {errors.details && <p className="mt-1 text-xs text-danger-500">{errors.details}</p>}
            </div>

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
