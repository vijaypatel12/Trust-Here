import { useState } from 'react';
import { Bell, ShieldCheck } from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import CompanyVerificationBanner from '../../components/company/CompanyVerificationBanner';
import IconCardHeader from '../../components/common/IconCardHeader';
import PageHeader from '../../components/common/PageHeader';
import SuccessBanner from '../../components/common/SuccessBanner';
import ToggleSetting from '../../components/common/ToggleSetting';
import useTimedMessage from '../../components/common/useTimedMessage';
import { useCompany } from '../../context/CompanyContext';

/** How long the "saved" confirmation stays visible, in milliseconds. */
const SAVED_MESSAGE_DURATION_MS = 3000;
const SAVED_MESSAGE = 'Company settings saved (API-ready for Flask backend).';

/**
 * Company preferences for offer issuance security controls and
 * impersonation alerts. Settings are kept in local state only.
 */
export default function CompanySettings() {
  const { profile } = useCompany();
  const [settings, setSettings] = useState({
    requireHashMatch: true,
    notifyUnrecognizedOffers: true,
    notifyExpiringOffers: true,
  });
  const [savedMsg, showSavedMsg] = useTimedMessage(SAVED_MESSAGE_DURATION_MS);

  const setField = (field) => (value) => setSettings((prev) => ({ ...prev, [field]: value }));

  const handleSave = (e) => {
    e.preventDefault();
    showSavedMsg(SAVED_MESSAGE);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Settings"
        description={`Configure offer issuance security controls and impersonation notifications for ${profile.companyName}.`}
      />

      <CompanyVerificationBanner profile={profile} compact />

      <SuccessBanner emphasis={false}>{savedMsg}</SuccessBanner>

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        <Card>
          <IconCardHeader
            icon={ShieldCheck}
            title="Issuance & Verification Rules"
            description="Controls for official offer validation"
          />

          <div className="space-y-4">
            <ToggleSetting
              title="Require Signature Hash Match"
              description="Automatically flag uploaded letters whose cryptographic hash is absent from your registry."
              checked={settings.requireHashMatch}
              onChange={setField('requireHashMatch')}
            />
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <IconCardHeader
              icon={Bell}
              title="Alert Preferences"
              description="Notification channels for compliance desk"
            />

            <div className="space-y-4">
              <ToggleSetting
                title="Unrecognized Offer Claim Alerts"
                description="Alert security desk immediately when a candidate uploads a letter not found in your registry."
                checked={settings.notifyUnrecognizedOffers}
                onChange={setField('notifyUnrecognizedOffers')}
              />
              <ToggleSetting
                title="Expiring Offer Reminders"
                description="Notify before issued offer expiry deadlines pass."
                checked={settings.notifyExpiringOffers}
                onChange={setField('notifyExpiringOffers')}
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
