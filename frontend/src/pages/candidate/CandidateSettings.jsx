import { useState } from 'react';
import { User, LockKeyhole, Bell } from 'lucide-react';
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
const SAVED_MESSAGE = 'Preferences saved locally (API-ready for Flask profile endpoint).';

/** Demo profile values used when the signed-in user has no value for a field. */
const DEMO_PROFILE = Object.freeze({
  name: 'Priya Sharma',
  email: 'candidate@demo.com',
  college: 'IIT Delhi',
});

/**
 * Candidate profile, compensation privacy and alert preferences. Values are
 * kept in local state only.
 */
export default function CandidateSettings() {
  const { user } = useAuth();

  const [profile, setProfile] = useState({
    name: user?.name || DEMO_PROFILE.name,
    email: user?.email || DEMO_PROFILE.email,
    college: user?.college || DEMO_PROFILE.college,
  });
  const [privacy, setPrivacy] = useState({
    requireExplicitConsent: true,
    maskCtcByDefault: true,
    emailAlerts: true,
  });
  const [savedMsg, showSavedMsg] = useTimedMessage(SAVED_MESSAGE_DURATION_MS);

  const setProfileField = (field) => (e) =>
    setProfile((prev) => ({ ...prev, [field]: e.target.value }));
  const setPrivacyField = (field) => (value) =>
    setPrivacy((prev) => ({ ...prev, [field]: value }));

  const handleSave = (e) => {
    e.preventDefault();
    showSavedMsg(SAVED_MESSAGE);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your candidate profile, default compensation privacy rules, and alerts."
      />

      <SuccessBanner emphasis={false}>{savedMsg}</SuccessBanner>

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        <Card>
          <IconCardHeader
            icon={User}
            title="Profile Information"
            description="Your verified candidate details"
          />

          <div className="space-y-4">
            <TextField
              label="Full Name"
              type="text"
              value={profile.name}
              onChange={setProfileField('name')}
            />
            <TextField label="Email" type="email" value={profile.email} disabled />
            <TextField
              label="College / University"
              type="text"
              value={profile.college}
              onChange={setProfileField('college')}
            />
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <IconCardHeader
              icon={LockKeyhole}
              title="Privacy & Notifications"
              description="Compensation & security preferences"
            />

            <div className="space-y-4">
              <ToggleSetting
                title="Require Explicit Consent for CTC Access"
                description="Block all external HR compensation lookups unless manually approved."
                checked={privacy.requireExplicitConsent}
                onChange={setPrivacyField('requireExplicitConsent')}
              />
              <ToggleSetting
                title="Mask CTC in Tables by Default"
                description="Keep salary numbers hidden until you click the reveal icon."
                checked={privacy.maskCtcByDefault}
                onChange={setPrivacyField('maskCtcByDefault')}
              />
              <ToggleSetting
                icon={Bell}
                title="Verification & Consent Alerts"
                description="Notify immediately when an HR team requests salary access."
                checked={privacy.emailAlerts}
                onChange={setPrivacyField('emailAlerts')}
              />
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
