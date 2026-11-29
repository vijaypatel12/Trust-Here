import { useState } from 'react';
import { User, LockKeyhole, Bell, CheckCircle2 } from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import { useAuth } from '../../context/AuthContext';

export default function CandidateSettings() {
  const { user } = useAuth();

  const [profile, setProfile] = useState({
    name: user?.name || 'Priya Sharma',
    email: user?.email || 'candidate@demo.com',
    college: user?.college || 'IIT Delhi',
  });
  const [privacy, setPrivacy] = useState({
    requireExplicitConsent: true,
    maskCtcByDefault: true,
    emailAlerts: true,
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
        <h1 className="text-2xl font-bold text-navy-900">Settings</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage your candidate profile, default compensation privacy rules, and alerts.
        </p>
      </div>

      {saved && (
        <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-600">
          <CheckCircle2 className="h-4 w-4" />
          Preferences saved locally (API-ready for Flask profile endpoint).
        </div>
      )}

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        {/* Profile */}
        <Card>
          <Card.Header>
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
                <User className="h-5 w-5" />
              </div>
              <div>
                <Card.Title>Profile Information</Card.Title>
                <Card.Description>Your verified candidate details</Card.Description>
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
              <label className="mb-1 block text-xs font-medium text-gray-700">Email</label>
              <input
                type="email"
                value={profile.email}
                disabled
                className="w-full rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm text-gray-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">College / University</label>
              <input
                type="text"
                value={profile.college}
                onChange={(e) => setProfile((p) => ({ ...p, college: e.target.value }))}
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400 focus:ring-2 focus:ring-navy-100"
              />
            </div>
          </div>
        </Card>

        {/* Privacy & Notifications */}
        <Card className="flex flex-col justify-between">
          <div>
            <Card.Header>
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
                  <LockKeyhole className="h-5 w-5" />
                </div>
                <div>
                  <Card.Title>Privacy &amp; Notifications</Card.Title>
                  <Card.Description>Compensation &amp; security preferences</Card.Description>
                </div>
              </div>
            </Card.Header>

            <div className="space-y-4">
              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    Require Explicit Consent for CTC Access
                  </p>
                  <p className="text-xs text-gray-500">
                    Block all external HR compensation lookups unless manually approved.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={privacy.requireExplicitConsent}
                  onChange={(e) =>
                    setPrivacy((p) => ({ ...p, requireExplicitConsent: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    Mask CTC in Tables by Default
                  </p>
                  <p className="text-xs text-gray-500">
                    Keep salary numbers hidden until you click the reveal icon.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={privacy.maskCtcByDefault}
                  onChange={(e) =>
                    setPrivacy((p) => ({ ...p, maskCtcByDefault: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 bg-gray-50 p-4 cursor-pointer">
                <div className="flex items-start gap-2">
                  <Bell className="mt-0.5 h-4 w-4 text-navy-600 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-navy-900">
                      Verification &amp; Consent Alerts
                    </p>
                    <p className="text-xs text-gray-500">
                      Notify immediately when an HR team requests salary access.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={privacy.emailAlerts}
                  onChange={(e) =>
                    setPrivacy((p) => ({ ...p, emailAlerts: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-navy-600"
                />
              </label>
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <Button type="submit" variant="primary">
              Save Preferences
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
}
