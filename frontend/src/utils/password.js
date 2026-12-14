// Mirrors backend/utils/passwordReset.js#validateNewPassword so patients see
// problems while typing. The server remains the source of truth.
export const MIN_PASSWORD_LENGTH = 8;

const COMMON = ['password1', '12345678a', 'qwerty123', 'abc12345', 'password123'];

export const passwordProblem = (password, { email = '', name = '' } = {}) => {
  const value = String(password || '');
  if (value.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters`;
  if (value.length > 128) return 'Use at most 128 characters';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'Include at least one letter and one number';
  const lowered = value.toLowerCase();
  const emailName = String(email).split('@')[0].toLowerCase();
  if ((emailName.length >= 4 && lowered.includes(emailName)) || lowered === String(name).trim().toLowerCase()) {
    return "Don't include your name or email";
  }
  if (/^(.)\1+$/.test(value) || COMMON.includes(lowered)) return 'That password is too easy to guess';
  return '';
};

/** 0–4 score for the strength meter (only meaningful once the rules pass). */
export const passwordScore = (password, context) => {
  const value = String(password || '');
  if (!value) return 0;
  if (passwordProblem(value, context)) return 1;
  let score = 2;
  if (value.length >= 12) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  return Math.min(score, 4);
};

export const SCORE_LABELS = ['', 'Too weak', 'Okay', 'Strong', 'Very strong'];
