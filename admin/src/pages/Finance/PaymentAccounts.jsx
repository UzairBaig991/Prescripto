import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { Field, inputClass, PageHeader, primaryButton } from '../../components/finance/ui';
import useFinanceApi from '../../utils/useFinanceApi';
import { METHOD_LABELS } from '../../utils/finance';

const METHODS = ['easypaisa', 'jazzcash', 'bank_transfer'];

const PaymentAccounts = () => {
  const api = useFinanceApi();
  const [settings, setSettings] = useState(null);
  const [stripe, setStripe] = useState(null);
  const [failed, setFailed] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/settings')
      .then((data) => {
        if (!active) return;
        setSettings(data.settings);
        setStripe(data.stripe);
      })
      .catch((error) => active && setFailed(error.message));
    return () => {
      active = false;
    };
  }, [api]);

  const change = (method, field, value) =>
    setSettings((current) => ({ ...current, [method]: { ...current[method], [field]: value } }));

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const data = await api.put('/settings', settings);
      setSettings(data.settings);
      toast.success(data.message);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="m-5 w-full max-w-4xl">
      <PageHeader title="Payment Methods" subtitle="Choose how patients can pay from home. Cash and card machine payments are always available at the Cash Desk." />
      {failed && <p className="text-sm text-red-600">{failed}</p>}
      {!settings ? (
        !failed && <p className="py-12 text-center text-gray-500">Loading…</p>
      ) : (
        <>
          <section className="mb-5 rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-gray-800">Online card (Stripe)</h2>
              <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${stripe.configured ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                {stripe.configured ? 'On' : 'Off'}
              </span>
            </div>
            <p className="mt-2 text-sm text-gray-600">
              {!stripe.configured
                ? 'To accept cards, add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET to backend/.env and restart the server.'
                : stripe.webhook
                  ? 'Patients can pay by card. Payments are confirmed automatically.'
                  : 'Cards work, but STRIPE_WEBHOOK_SECRET is missing: a payment is only recorded if the patient returns to the website.'}
            </p>
          </section>
          <form onSubmit={save} className="space-y-5">
            {METHODS.map((method) => {
              const account = settings[method];
              return (
                <section key={method} className="rounded-xl border bg-white p-5 shadow-sm">
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <span className="font-semibold text-gray-800">{METHOD_LABELS[method]}</span>
                    <input type="checkbox" className="h-5 w-5 accent-primary" checked={account.enabled} onChange={(e) => change(method, 'enabled', e.target.checked)} />
                  </label>
                  {account.enabled && (
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <Field label="Account title">
                        <input required maxLength={80} className={inputClass} value={account.accountTitle} onChange={(e) => change(method, 'accountTitle', e.target.value)} />
                      </Field>
                      <Field label={method === 'bank_transfer' ? 'Account number or IBAN' : 'Mobile account number'}>
                        <input required pattern="[A-Za-z0-9 \-]{6,40}" title="6 to 40 letters or digits" className={inputClass} value={account.accountNumber} onChange={(e) => change(method, 'accountNumber', e.target.value)} />
                      </Field>
                      {method === 'bank_transfer' && (
                        <Field label="Bank name">
                          <input required maxLength={80} className={inputClass} value={account.bankName} onChange={(e) => change(method, 'bankName', e.target.value)} />
                        </Field>
                      )}
                      <Field label="Note for patients (optional)">
                        <input maxLength={300} className={inputClass} value={account.instructions} onChange={(e) => change(method, 'instructions', e.target.value)} />
                      </Field>
                    </div>
                  )}
                </section>
              );
            })}
            <p className="text-sm text-gray-500">Patients send money to these numbers, so check them carefully. Every change is kept in the Activity Log.</p>
            <button disabled={saving} className={primaryButton}>{saving ? 'Saving…' : 'Save payment methods'}</button>
          </form>
        </>
      )}
    </main>
  );
};

export default PaymentAccounts;
