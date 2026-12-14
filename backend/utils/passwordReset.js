import crypto from 'crypto';

export const RESET_TOKEN_TTL_MINUTES = 30;
export const MIN_PASSWORD_LENGTH = 8;

/** A fresh single-use reset token (sent by email) and the hash we store. */
export const createResetToken = () => {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, tokenHash: hashResetToken(token) };
};

export const hashResetToken = (token) =>
  crypto.createHash('sha256').update(String(token || '')).digest('hex');

export const resetExpiryFrom = (now = new Date()) =>
  new Date(now.getTime() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

/**
 * Base URL of the patient web app, used to build links in emails.
 * It is NEVER taken from request headers (Origin/Host): an attacker could
 * otherwise request a reset for a victim and have the emailed link point to
 * their own site, capturing the token when the victim clicks it.
 */
export const getPatientAppUrl = (env = process.env) => {
  const configured = String(env.PATIENT_APP_URL || '').trim();
  const firstCorsOrigin = String(env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .find(Boolean);
  return (configured || firstCorsOrigin || 'http://localhost:5173').replace(/\/+$/, '');
};

export const buildResetUrl = (token, email, env = process.env) =>
  `${getPatientAppUrl(env)}/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;

/** Basic strength rules shared by sign-up, change and reset. Returns an error message or ''. */
export const validateNewPassword = (password, { email = '', name = '' } = {}) => {
  const value = String(password || '');
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (value.length > 128) {
    return 'Password must be at most 128 characters';
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return 'Password must include at least one letter and one number';
  }
  const lowered = value.toLowerCase();
  const emailName = String(email).split('@')[0].toLowerCase();
  if ((emailName.length >= 4 && lowered.includes(emailName)) || lowered === String(name).trim().toLowerCase()) {
    return 'Password must not contain your name or email';
  }
  if (/^(.)\1+$/.test(value) || ['password1', '12345678a', 'qwerty123', 'abc12345', 'password123'].includes(lowered)) {
    return 'That password is too easy to guess';
  }
  return '';
};
