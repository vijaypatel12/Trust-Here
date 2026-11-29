import { useState } from 'react';
import { Bell, ShieldCheck, CheckCircle2 } from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import { useCompany } from '../../context/CompanyContext';

export default function CompanySettings() {
  const { profile } = useCompany();
  const [settings, setSettings] = useState({
    requireHashMatch: true,
    notifyUnrecognizedOffers: true,
    notifyExpiringOffers: true,
  });
  const [saved, setSaved] = useState(false);

  const handleSave = (e) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Company Settings</h1>
        <p className="mt-1 text-sm text-gray-500">
          Configure offer issuance security controls and impersonation notifications for {profile.companyName}.
        </p>
      </div>

      <CompanyVerificationBanner profile={profile} compact />

      {saved && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-600">
          <CheckCircle2 className="h-4 w-4" />
          Company settings saved (API-ready for Flask backend).
        </div>
      )}

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        <Card>
          <Card.Header>
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <Card.Title>Issuance &amp; Verification Rules</Card.Title>
                <Card.Description>Controls for official offer validation</Card.Description>
              </div>
            </div>
          </Card.Header>

          <div className="space-y-4">
            <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-navy-900">
                  Require Signature Hash Match
                </p>
                <p className="text-xs text-gray-500">
                  Automatically flag uploaded letters whose cryptographic hash is absent from your registry.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.requireHashMatch}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, requireHashMatch: e.target.checked }))
                }
                className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
              />
            </label>
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <Card.Header>
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
                  <Bell className="h-5 w-5" />
                </div>
                <div>
                  <Card.Title>Alert Preferences</Card.Title>
                  <Card.Description>Notification channels for compliance desk</Card.Description>
                </div>
              </div>
            </Card.Header>

            <div className="space-y-4">
              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    Unrecognized Offer Claim Alerts
                  </p>
                  <p className="text-xs text-gray-500">
                    Alert security desk immediately when a candidate uploads a letter not found in your registry.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.notifyUnrecognizedOffers}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, notifyUnrecognizedOffers: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    Expiring Offer Reminders
                  </p>
                  <p className="text-xs text-gray-500">
                    Notify before issued offer expiry deadlines pass.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.notifyExpiringOffers}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, notifyExpiringOffers: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
                />
              </label>
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <Button type="submit" variant="primary">
              Save Settings
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
}
