import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { AdminContext } from '../../context/AdminContext';
import { normalizeWhatsAppPhone } from '../../utils/whatsapp';

const Settings = () => {
  const { backendUrl, aToken } = useContext(AdminContext);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const [testEmail, setTestEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const [testPhone, setTestPhone] = useState('03001234567');
  const [testWaText, setTestWaText] = useState('Hello from Prescripto! This is a WhatsApp test message.');
  const [sendingWa, setSendingWa] = useState(false);

  const handleSendTestWhatsAppApi = async () => {
    setSendingWa(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/admin/communications/test-whatsapp`,
        { to: testPhone, message: testWaText },
        { headers: { atoken: aToken } }
      );
      if (data.success) {
        toast.success(data.message);
        if (!data.sentViaApi && data.deepLink) {
          window.open(data.deepLink, '_blank', 'noopener,noreferrer');
        }
      } else {
        toast.error(data.message || 'Unable to send WhatsApp test.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send WhatsApp test.');
    } finally {
      setSendingWa(false);
    }
  };

  const loadStatus = async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(`${backendUrl}/api/admin/communications/status`, {
        headers: { atoken: aToken },
      });
      if (data.success) {
        setStatus(data);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to check communications status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, [backendUrl, aToken]);

  const handleSendTestEmail = async (event) => {
    event.preventDefault();
    setSendingEmail(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/admin/communications/test-email`,
        { to: testEmail },
        { headers: { atoken: aToken } }
      );
      if (data.success) {
        toast.success(data.message);
      } else {
        toast.error(data.message || 'Unable to send test email.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send test email.');
    } finally {
      setSendingEmail(false);
    }
  };

  const normalizedTestPhone = normalizeWhatsAppPhone(testPhone);
  const testWaUrl = normalizedTestPhone
    ? `https://wa.me/${normalizedTestPhone}?text=${encodeURIComponent(testWaText.trim())}`
    : '';

  return (
    <main className="m-5 w-full max-w-5xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">Email & WhatsApp Communications</h1>
          <p className="mt-1 text-sm text-gray-500">
            Verify your SMTP email delivery and test WhatsApp patient messaging.
          </p>
        </div>
        <button
          type="button"
          onClick={loadStatus}
          disabled={loading}
          className="rounded-lg border bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {loading ? 'Checking…' : 'Refresh Status'}
        </button>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Email SMTP Card */}
        <section className="rounded-xl border bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Email Notifications (SMTP)</h2>
            {!loading && status?.email && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  status.email.verified
                    ? 'bg-green-50 text-green-700'
                    : status.email.configured
                      ? 'bg-red-50 text-red-700'
                      : 'bg-amber-50 text-amber-800'
                }`}
              >
                {status.email.verified
                  ? 'Connected & Verified'
                  : status.email.configured
                    ? 'Auth / Connection Error'
                    : 'Not Configured'}
              </span>
            )}
          </div>

          <p className="text-xs text-gray-600 leading-5">
            Automatically sends welcome emails, booking confirmations, reschedule/cancellation notices,
            digital prescriptions, and manual reminders when <code>EMAIL_USER</code> and{' '}
            <code>EMAIL_PASS</code> are set in <code>backend/.env</code>.
          </p>

          {status?.email?.reason && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {status.email.reason}
            </p>
          )}

          <form onSubmit={handleSendTestEmail} className="space-y-3 pt-2 border-t">
            <label className="block text-sm font-medium text-gray-700">
              Send a Test Email
              <input
                type="email"
                required
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={sendingEmail}
              className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-white hover:opacity-95 disabled:opacity-60"
            >
              {sendingEmail ? 'Sending…' : 'Send Test Email'}
            </button>
          </form>
        </section>

        {/* WhatsApp Card */}
        <section className="rounded-xl border bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">WhatsApp Messaging</h2>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              {status?.whatsapp?.cloudApiConfigured
                ? 'Meta Cloud API Active'
                : status?.whatsapp?.twilioConfigured
                  ? 'Twilio WhatsApp API Active'
                  : 'Direct Links Ready'}
            </span>
          </div>

          <p className="text-xs text-gray-600 leading-5">
            Sends formal confirmation letters, reschedules, cancellations, prescriptions, and reminders.
            Works out-of-the-box with auto-launched <code>wa.me</code> links, or add{' '}
            <strong>Meta Cloud API</strong> / <strong>Twilio WhatsApp</strong> keys in{' '}
            <code>backend/.env</code> for silent background delivery.
          </p>

          <div className="space-y-3 pt-2 border-t text-sm">
            <label className="block font-medium text-gray-700">
              Test Phone Normalization &amp; Link
              <input
                type="text"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="e.g. 0300-1234567 or +923001234567"
                className="mt-1 w-full rounded-lg border px-3 py-2 font-normal"
              />
            </label>
            <p className="text-xs text-gray-500">
              Normalized WhatsApp number:{' '}
              {normalizedTestPhone ? (
                <span className="font-semibold text-emerald-700">+{normalizedTestPhone} (Valid)</span>
              ) : (
                <span className="font-semibold text-red-600">Invalid / placeholder number</span>
              )}
            </p>
            <label className="block font-medium text-gray-700">
              Test Message
              <input
                type="text"
                value={testWaText}
                onChange={(e) => setTestWaText(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 font-normal"
              />
            </label>
            {normalizedTestPhone ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSendTestWhatsAppApi}
                  disabled={sendingWa}
                  className="rounded-lg bg-[#25D366] px-4 py-2 text-sm font-medium text-white hover:bg-[#1ebe5d] disabled:opacity-60"
                >
                  {sendingWa ? 'Sending…' : 'Send Test WhatsApp'}
                </button>
                <a
                  href={testWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block rounded-lg border border-emerald-300 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50"
                >
                  Open in WhatsApp
                </a>
              </div>
            ) : (
              <button
                type="button"
                disabled
                className="rounded-lg bg-gray-200 px-5 py-2 text-sm font-medium text-gray-500 cursor-not-allowed"
              >
                Enter a valid phone number
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};

export default Settings;
