import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { toast } from 'react-toastify';
import { useSecurityApi } from '../utils/useFinanceApi';
import { dangerButton, Field, inputClass, primaryButton, quietButton } from './finance/ui';

const CodeField = ({ value, onChange, hint }) => (
  <Field label="Code from your app" hint={hint}>
    <input required autoComplete="one-time-code" className={inputClass} value={value} onChange={(event) => onChange(event.target.value)} />
  </Field>
);

/** Turn two-step sign-in on or off for whoever is signed in. */
const TwoStepSignIn = () => {
  const api = useSecurityApi();
  const [status, setStatus] = useState(null);
  const [step, setStep] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api.get('/two-factor').then((data) => active && setStatus(data)).catch((error) => active && toast.error(error.message));
    return () => {
      active = false;
    };
  }, [api]);

  const go = (next) => {
    setStep(next);
    setPassword('');
    setCode('');
  };
  const run = (action) => async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const start = run(async () => {
    const { key, uri } = await api.post('/two-factor/setup', { password });
    setSetup({ key, image: await QRCode.toDataURL(uri, { width: 200, margin: 1 }) });
    go('scan');
  });
  const confirm = run(async () => {
    const data = await api.post('/two-factor/enable', { code });
    setCodes(data.recoveryCodes);
    setSetup(null);
    setStatus({ enabled: true, recoveryLeft: data.recoveryCodes.length });
    go('codes');
  });
  const turnOff = run(async () => {
    toast.success((await api.post('/two-factor/disable', { password, code })).message);
    setStatus({ enabled: false });
    go('');
  });

  const passwordField = (
    <Field label="Your password"><input required type="password" autoComplete="current-password" className={inputClass} value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
  );
  const cancel = <button type="button" className={quietButton} onClick={() => { setSetup(null); go(''); }}>Cancel</button>;

  return (
    <section className="max-w-xl rounded-xl border bg-white p-6 text-sm text-gray-700 shadow-sm">
      <h2 className="text-lg font-semibold text-gray-800">Two-step sign-in</h2>
      <p className="mb-4 text-gray-500">After your password, you also enter a code from an app on your phone. A stolen password is then not enough to get in.</p>
      {!status ? (
        <p className="text-gray-500">Loading…</p>
      ) : step === 'password' ? (
        <form onSubmit={start} className="space-y-4">{passwordField}<div className="flex gap-2"><button disabled={busy} className={primaryButton}>Continue</button>{cancel}</div></form>
      ) : step === 'scan' ? (
        <form onSubmit={confirm} className="space-y-4">
          <p>Scan this with Google Authenticator, Microsoft Authenticator or a similar app.</p>
          <img src={setup.image} alt="QR code for your authenticator app" width="200" height="200" className="rounded-lg border bg-white" />
          <p>Can&apos;t scan it? Type this key: <span className="break-all font-mono text-gray-900">{setup.key.replace(/(.{4})/g, '$1 ')}</span></p>
          <CodeField value={code} onChange={setCode} />
          <div className="flex gap-2"><button disabled={busy} className={primaryButton}>Turn on</button>{cancel}</div>
        </form>
      ) : step === 'codes' ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">Two-step sign-in is on. Save these recovery codes now; they are not shown again. Each one signs you in once if you lose your phone.</p>
          <ul className="grid grid-cols-2 gap-2 rounded-lg border p-4 font-mono text-gray-900">{codes.map((item) => <li key={item}>{item}</li>)}</ul>
          <div className="flex gap-2">
            <button type="button" className={quietButton} onClick={() => navigator.clipboard?.writeText(codes.join('\n')).then(() => toast.success('Copied.'), () => toast.error('Could not copy.'))}>Copy</button>
            <button type="button" className={primaryButton} onClick={() => { setCodes(null); go(''); }}>I saved them</button>
          </div>
        </div>
      ) : step === 'off' ? (
        <form onSubmit={turnOff} className="space-y-4">{passwordField}<CodeField value={code} onChange={setCode} hint="Or one of your recovery codes" /><div className="flex gap-2"><button disabled={busy} className={dangerButton}>Turn off</button>{cancel}</div></form>
      ) : status.enabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p><span className="font-medium text-emerald-700">✓ On.</span> {status.recoveryLeft} recovery {status.recoveryLeft === 1 ? 'code' : 'codes'} left.</p>
          <button type="button" className={dangerButton} onClick={() => go('off')}>Turn off</button>
        </div>
      ) : (
        <button type="button" className={primaryButton} onClick={() => go('password')}>Set up</button>
      )}
    </section>
  );
};

export default TwoStepSignIn;
