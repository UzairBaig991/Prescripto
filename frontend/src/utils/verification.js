// Helpers for the tamper-proof verification code printed on receipts and prescriptions.

/** "ABCD2345" -> "ABCD-2345" for easier reading aloud and typing. */
export const formatVerificationCode = (code) => {
  const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
};

/** Public link a third party can open to confirm the document is genuine. */
export const buildVerificationUrl = (appointment, origin = typeof window !== 'undefined' ? window.location.origin : '') => {
  const ref = String(appointment?.bookingRef || '').trim();
  const code = String(appointment?.verificationCode || '').trim();
  if (!ref || !code) return '';
  return `${origin}/verify/${encodeURIComponent(ref)}?code=${encodeURIComponent(code)}`;
};
