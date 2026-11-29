import { useState } from 'react';
import { User, Building2, Bell, CheckCircle2 } from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import { useAuth } from '../../context/AuthContext';

export default function HRSettings() {
  const { user } = useAuth();
  const [profile, setProfile] = useState({
    name: user?.name || 'Rahul Mehta',
    email: user?.email || 'hr@demo.com',
    company: user?.company || 'TechCorp',
  });
  const [prefs, setPrefs] = useState({
    autoNotifyFraud: true,
    consentDigest: true,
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
        <h1 className="text-2xl font-bold text-navy-900">HR Settings</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage your HR profile, organization link, and verification alert preferences.
        </p>
      </div>

      {saved && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-600">
          <CheckCircle2 className="h-4 w-4" />
          HR preferences saved (ready for Flask API persistence).
        </div>
      )}

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        <Card>
          <Card.Header>
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
                <User className="h-5 w-5" />
              </div>
              <div>
                <Card.Title>HR Profile</Card.Title>
                <Card.Description>Authorized recruiter account</Card.Description>
              </div>
            </div>
          </Card.Header>

          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Full Name</label>
              <input
                type="text"
                value={profile.name}
                onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Work Email</label>
              <input
                type="email"
                value={profile.email}
                disabled
                className="w-full rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm text-gray-500"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-gray-700">
                <Building2 className="h-3.5 w-3.5 text-gray-400" />
                Organization
              </label>
              <input
                type="text"
                value={profile.company}
                onChange={(e) => setProfile((p) => ({ ...p, company: e.target.value }))}
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
              />
            </div>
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
                  <Card.Title>Notifications &amp; Compliance</Card.Title>
                  <Card.Description>Alert routing for verification workflow</Card.Description>
                </div>
              </div>
            </Card.Header>

            <div className="space-y-4">
              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    Real-Time Brand Impersonation Alerts
                  </p>
                  <p className="text-xs text-gray-500">
                    Receive instant notifications when fake offers reference your company.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.autoNotifyFraud}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, autoNotifyFraud: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    Consent Response Alerts
                  </p>
                  <p className="text-xs text-gray-500">
                    Notify when a candidate accepts or rejects a salary access request.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.consentDigest}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, consentDigest: e.target.checked }))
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
