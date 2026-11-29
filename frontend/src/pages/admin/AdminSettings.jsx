import { useState } from 'react';
import { ShieldCheck, Bell, Lock, CheckCircle2 } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import { useAdmin } from '../../context/AdminContext';

export default function AdminSettings() {
  const { settings, updateSettings } = useAdmin();
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      await updateSettings(form);
      setSavedMsg('Platform governance settings updated and logged in Audit Logs.');
      setTimeout(() => setSavedMsg(''), 3500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Admin Governance Settings</h1>
        <p className="mt-1 text-sm text-gray-500">
          Configure OfferTrust AI detection thresholds, evidence-first blacklisting safeguards, and audit preferences.
        </p>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-600">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {savedMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-2">
        {/* Non-Bypassable Safeguards */}
        <Card>
          <Card.Header>
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <Card.Title>Trust &amp; Due-Process Safeguards</Card.Title>
                <Card.Description>Mandatory controls protecting fairness &amp; verification</Card.Description>
              </div>
            </div>
          </Card.Header>

          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-navy-900">
                    Require Verified Evidence Before Blacklisting
                  </p>
                  <Badge color="success" size="sm">
                    <Lock className="h-3 w-3" /> Enforced
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Prevents any candidate, HR professional, or company from being blacklisted based solely on an allegation.
                </p>
              </div>
            </div>

            <div className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-navy-900">
                    Manual Admin Approval for Companies
                  </p>
                  <Badge color="success" size="sm">
                    <Lock className="h-3 w-3" /> Enforced
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Newly registered companies remain Pending Approval until an Admin validates CIN and domain proof.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-navy-900">
                  AI Fraud Escalation Threshold (%)
                </label>
                <span className="font-mono text-sm font-bold text-navy-700">
                  {form.aiFraudThreshold}%
                </span>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Offers scoring below this trust threshold automatically route to Verification Requests.
              </p>
              <input
                type="range"
                min={40}
                max={90}
                step={5}
                value={form.aiFraudThreshold}
                onChange={(e) =>
                  setForm((p) => ({ ...p, aiFraudThreshold: Number(e.target.value) }))
                }
                className="mt-3 w-full accent-navy-700"
              />
            </div>

            <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-navy-900">
                  Auto-Flag Lookalike Recruitment Domains
                </p>
                <p className="text-xs text-gray-500">
                  Automatically open a Verification/Fraud flag when uploaded offer sender domains resemble verified brands.
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.autoFlagLookalikeDomains}
                onChange={(e) =>
                  setForm((p) => ({ ...p, autoFlagLookalikeDomains: e.target.checked }))
                }
                className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
              />
            </label>
          </div>
        </Card>

        {/* Notifications & Retention */}
        <Card className="flex flex-col justify-between">
          <div>
            <Card.Header>
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
                  <Bell className="h-5 w-5" />
                </div>
                <div>
                  <Card.Title>Alerts &amp; Audit Retention</Card.Title>
                  <Card.Description>Configure real-time governance notifications</Card.Description>
                </div>
              </div>
            </Card.Header>

            <div className="space-y-4">
              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    High-Severity Fraud Alerts
                  </p>
                  <p className="text-xs text-gray-500">
                    Notify admin desk immediately when payment demands or forged CINs are detected.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.notifyHighRiskFraud}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, notifyHighRiskFraud: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    New Company Verification Alerts
                  </p>
                  <p className="text-xs text-gray-500">
                    Notify when organizations submit CIN/domain documents for onboarding approval.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.notifyCompanyRegistrations}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, notifyCompanyRegistrations: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    Blacklist Appeal Submissions
                  </p>
                  <p className="text-xs text-gray-500">
                    Alert admin reviewers whenever a blacklisted entity files an appeal with documentation.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.notifyBlacklistAppeals}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, notifyBlacklistAppeals: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
                />
              </label>

              <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                <label className="mb-1 block text-sm font-semibold text-navy-900">
                  Audit Log Retention Period
                </label>
                <select
                  value={form.auditRetentionDays}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, auditRetentionDays: Number(e.target.value) }))
                  }
                  className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-navy-400"
                >
                  <option value={180}>180 Days</option>
                  <option value={365}>365 Days (Recommended)</option>
                  <option value={730}>730 Days (2 Years)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Governance Settings'}
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
}
