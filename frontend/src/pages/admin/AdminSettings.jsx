import { useState } from 'react';
import { ShieldCheck, Bell, Lock } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import IconCardHeader from '../../components/common/IconCardHeader';
import PageHeader from '../../components/common/PageHeader';
import SuccessBanner from '../../components/common/SuccessBanner';
import ToggleSetting from '../../components/common/ToggleSetting';
import useTimedMessage from '../../components/common/useTimedMessage';
import { useAdmin } from '../../context/AdminContext';

/** Bounds and step for the AI fraud escalation threshold slider (percent). */
const FRAUD_THRESHOLD = Object.freeze({ min: 40, max: 90, step: 5 });

const RETENTION_OPTIONS = [
  { days: 180, label: '180 Days' },
  { days: 365, label: '365 Days (Recommended)' },
  { days: 730, label: '730 Days (2 Years)' },
];

const SETTING_PANEL_CLASS = 'rounded-xl border border-gray-100 bg-gray-50 p-4';

/**
 * Read-only row describing a safeguard that is always enforced.
 *
 * @param {object} props
 * @param {string} props.title - Safeguard name.
 * @param {string} props.description - What the safeguard guarantees.
 */
function EnforcedSafeguard({ title, description }) {
  return (
    <div className={`flex items-start justify-between gap-4 ${SETTING_PANEL_CLASS}`}>
      <div>
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-navy-900">{title}</p>
          <Badge color="success" size="sm">
            <Lock className="h-3 w-3" /> Enforced
          </Badge>
        </div>
        <p className="mt-1 text-xs text-gray-500">{description}</p>
      </div>
    </div>
  );
}

/**
 * Admin governance settings: enforced safeguards, AI escalation threshold,
 * alert preferences and audit retention.
 */
export default function AdminSettings() {
  const { settings, updateSettings } = useAdmin();
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, showSavedMsg, clearSavedMsg] = useTimedMessage();

  const setField = (field) => (value) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    clearSavedMsg();
    try {
      await updateSettings(form);
      showSavedMsg('Platform governance settings updated and logged in Audit Logs.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Governance Settings"
        description="Configure OfferTrust AI detection thresholds, evidence-first blacklisting safeguards, and audit preferences."
      />

      <SuccessBanner>{savedMsg}</SuccessBanner>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-2">
        {/* Non-bypassable safeguards */}
        <Card>
          <IconCardHeader
            icon={ShieldCheck}
            title="Trust & Due-Process Safeguards"
            description="Mandatory controls protecting fairness & verification"
          />

          <div className="space-y-4">
            <EnforcedSafeguard
              title="Require Verified Evidence Before Blacklisting"
              description="Prevents any candidate, HR professional, or company from being blacklisted based solely on an allegation."
            />
            <EnforcedSafeguard
              title="Manual Admin Approval for Companies"
              description="Newly registered companies remain Pending Approval until an Admin validates CIN and domain proof."
            />

            <div className={SETTING_PANEL_CLASS}>
              <div className="flex items-center justify-between">
                <label htmlFor="ai-fraud-threshold" className="text-sm font-semibold text-navy-900">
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
                id="ai-fraud-threshold"
                type="range"
                min={FRAUD_THRESHOLD.min}
                max={FRAUD_THRESHOLD.max}
                step={FRAUD_THRESHOLD.step}
                value={form.aiFraudThreshold}
                onChange={(e) => setField('aiFraudThreshold')(Number(e.target.value))}
                className="mt-3 w-full accent-navy-700"
              />
            </div>

            <ToggleSetting
              title="Auto-Flag Lookalike Recruitment Domains"
              description="Automatically open a Verification/Fraud flag when uploaded offer sender domains resemble verified brands."
              checked={form.autoFlagLookalikeDomains}
              onChange={setField('autoFlagLookalikeDomains')}
            />
          </div>
        </Card>

        {/* Notifications & retention */}
        <Card className="flex flex-col justify-between">
          <div>
            <IconCardHeader
              icon={Bell}
              title="Alerts & Audit Retention"
              description="Configure real-time governance notifications"
            />

            <div className="space-y-4">
              <ToggleSetting
                title="High-Severity Fraud Alerts"
                description="Notify admin desk immediately when payment demands or forged CINs are detected."
                checked={form.notifyHighRiskFraud}
                onChange={setField('notifyHighRiskFraud')}
              />
              <ToggleSetting
                title="New Company Verification Alerts"
                description="Notify when organizations submit CIN/domain documents for onboarding approval."
                checked={form.notifyCompanyRegistrations}
                onChange={setField('notifyCompanyRegistrations')}
              />
              <ToggleSetting
                title="Blacklist Appeal Submissions"
                description="Alert admin reviewers whenever a blacklisted entity files an appeal with documentation."
                checked={form.notifyBlacklistAppeals}
                onChange={setField('notifyBlacklistAppeals')}
              />

              <div className={SETTING_PANEL_CLASS}>
                <label
                  htmlFor="audit-retention"
                  className="mb-1 block text-sm font-semibold text-navy-900"
                >
                  Audit Log Retention Period
                </label>
                <select
                  id="audit-retention"
                  value={form.auditRetentionDays}
                  onChange={(e) => setField('auditRetentionDays')(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-navy-400"
                >
                  {RETENTION_OPTIONS.map(({ days, label }) => (
                    <option key={days} value={days}>
                      {label}
                    </option>
                  ))}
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
