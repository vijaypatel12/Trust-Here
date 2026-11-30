import { useState } from 'react';
import { User, Building2, Bell } from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import IconCardHeader from '../../components/common/IconCardHeader';
import PageHeader from '../../components/common/PageHeader';
import SuccessBanner from '../../components/common/SuccessBanner';
import TextField from '../../components/common/TextField';
import ToggleSetting from '../../components/common/ToggleSetting';
import useTimedMessage from '../../components/common/useTimedMessage';
import { useAuth } from '../../context/AuthContext';

/** How long the "saved" confirmation stays visible, in milliseconds. */
const SAVED_MESSAGE_DURATION_MS = 3000;
const SAVED_MESSAGE = 'HR preferences saved (ready for Flask API persistence).';

/** Demo profile values used when the signed-in user has no value for a field. */
const DEMO_PROFILE = Object.freeze({
  name: 'Rahul Mehta',
  email: 'hr@demo.com',
  company: 'TechCorp',
});

/**
 * HR profile and notification preferences. Values are kept in local state only.
 */
export default function HRSettings() {
  const { user } = useAuth();
  const [profile, setProfile] = useState({
    name: user?.name || DEMO_PROFILE.name,
    email: user?.email || DEMO_PROFILE.email,
    company: user?.company || DEMO_PROFILE.company,
  });
  const [prefs, setPrefs] = useState({
    autoNotifyFraud: true,
    consentDigest: true,
  });
  const [savedMsg, showSavedMsg] = useTimedMessage(SAVED_MESSAGE_DURATION_MS);

  const setProfileField = (field) => (e) =>
    setProfile((prev) => ({ ...prev, [field]: e.target.value }));
  const setPref = (field) => (value) => setPrefs((prev) => ({ ...prev, [field]: value }));

  const handleSave = (e) => {
    e.preventDefault();
    showSavedMsg(SAVED_MESSAGE);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="HR Settings"
        description="Manage your HR profile, organization link, and verification alert preferences."
      />

      <SuccessBanner emphasis={false}>{savedMsg}</SuccessBanner>

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        <Card>
          <IconCardHeader
            icon={User}
            title="HR Profile"
            description="Authorized recruiter account"
          />

          <div className="space-y-4">
            <TextField
              label="Full Name"
              type="text"
              value={profile.name}
              onChange={setProfileField('name')}
            />
            <TextField label="Work Email" type="email" value={profile.email} disabled />
            <TextField
              label="Organization"
              labelIcon={Building2}
              type="text"
              value={profile.company}
              onChange={setProfileField('company')}
            />
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <IconCardHeader
              icon={Bell}
              title="Notifications & Compliance"
              description="Alert routing for verification workflow"
            />

            <div className="space-y-4">
              <ToggleSetting
                title="Real-Time Brand Impersonation Alerts"
                description="Receive instant notifications when fake offers reference your company."
                checked={prefs.autoNotifyFraud}
                onChange={setPref('autoNotifyFraud')}
              />
              <ToggleSetting
                title="Consent Response Alerts"
                description="Notify when a candidate accepts or rejects a salary access request."
                checked={prefs.consentDigest}
                onChange={setPref('consentDigest')}
              />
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
