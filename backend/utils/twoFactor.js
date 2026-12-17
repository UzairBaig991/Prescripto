import crypto from 'crypto';
import twoFactorModel from '../models/twoFactorModel.js';
import { RequestError } from './httpErrors.js';
import { safeEqual } from './tokens.js';

// Six-digit codes from an authenticator app (TOTP, RFC 6238: SHA-1, 30 seconds).
const STEP_SECONDS = 30;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

export const toBase32 = (bytes) => {
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  return (bits.match(/.{1,5}/g) || []).map((chunk) => ALPHABET[parseInt(chunk.padEnd(5, '0'), 2)]).join('');
};

export const codeAt = (secret, step) => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = crypto.createHmac('sha1', secret).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
};

export const stepNow = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

/** The time step a code belongs to, or null. One step either side allows for a slow clock. */
export const matchStep = (secret, code, { now = Date.now(), after = 0 } = {}) => {
  const current = stepNow(now);
  return [current, current - 1, current + 1].find((step) => step > after && safeEqual(codeAt(secret, step), code)) ?? null;
};

// The key that makes codes is encrypted, so a copy of the database alone can't sign anyone in.
const encryptionKey = () => Buffer.from(crypto.hkdfSync('sha256', String(process.env.JWT_SECRET), '', 'prescripto-two-factor', 32));

export const encryptSecret = (secret) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const body = Buffer.concat([cipher.update(secret), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
};

export const decryptSecret = (text) => {
  const bytes = Buffer.from(text, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), bytes.subarray(0, 12), { authTagLength: 16 });
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
};

const readSecret = (row) => {
  try {
    return decryptSecret(row.secret);
  } catch {
    // JWT_SECRET has changed since it was set up.
    throw new RequestError('Two-step sign-in must be reset for this account. See "Two-step sign-in" in the README', 409);
  }
};

const cleanCode = (code) => String(code ?? '').replace(/[\s-]/g, '').toUpperCase();
const hashRecovery = (code) => crypto.createHash('sha256').update(cleanCode(code)).digest('hex');

export const isTwoFactorOn = async (account) => Boolean(await twoFactorModel.exists({ account, enabled: true }));

export const startSetup = async (account, label) => {
  if (await isTwoFactorOn(account)) throw new RequestError('Two-step sign-in is already on');
  const secret = crypto.randomBytes(20);
  await twoFactorModel.findOneAndUpdate(
    { account, enabled: { $ne: true } },
    { secret: encryptSecret(secret), lastStep: 0, recoveryHashes: [], failures: 0, lockedUntil: null },
    { upsert: true }
  );
  const key = toBase32(secret);
  return { key, uri: `otpauth://totp/Prescripto:${encodeURIComponent(label)}?secret=${key}&issuer=Prescripto` };
};

/** Turn it on once the person proves their app works. Returns one-time recovery codes. */
export const finishSetup = async (account, code) => {
  const row = await twoFactorModel.findOne({ account, enabled: false });
  if (!row) throw new RequestError('Start the setup again');
  const step = matchStep(readSecret(row), cleanCode(code));
  if (!step) throw new RequestError('That code is not right. Check the time on your phone and try the next code', 400);
  const recoveryCodes = Array.from({ length: 8 }, () => toBase32(crypto.randomBytes(10)).slice(0, 12).replace(/(.{4})(?=.)/g, '$1-'));
  const { modifiedCount } = await twoFactorModel.updateOne(
    { _id: row._id, enabled: false, secret: row.secret },
    { enabled: true, lastStep: step, recoveryHashes: recoveryCodes.map(hashRecovery) }
  );
  if (!modifiedCount) throw new RequestError('Start the setup again');
  return recoveryCodes;
};

/** Check a code from the app, or use up a recovery code. Throws when it isn't accepted. */
export const redeemCode = async (account, input) => {
  const row = await twoFactorModel.findOne({ account, enabled: true });
  if (!row) return;
  if (row.lockedUntil && row.lockedUntil > new Date()) {
    throw new RequestError('Too many wrong codes. Please wait 15 minutes and try again', 429);
  }
  const code = cleanCode(input);
  const fresh = { failures: 0, lockedUntil: null };
  let accepted = 0;
  if (/^\d{6}$/.test(code)) {
    const step = matchStep(readSecret(row), code, { after: row.lastStep });
    if (step) ({ modifiedCount: accepted } = await twoFactorModel.updateOne({ _id: row._id, lastStep: { $lt: step } }, { lastStep: step, ...fresh }));
  } else if (code.length === 12) {
    const hash = hashRecovery(code);
    ({ modifiedCount: accepted } = await twoFactorModel.updateOne({ _id: row._id, recoveryHashes: hash }, { $pull: { recoveryHashes: hash }, ...fresh }));
  }
  if (accepted) return;
  const after = await twoFactorModel.findByIdAndUpdate(row._id, { $inc: { failures: 1 } }, { returnDocument: 'after' });
  if (after?.failures >= MAX_FAILURES) {
    await twoFactorModel.updateOne({ _id: row._id }, { failures: 0, lockedUntil: new Date(Date.now() + LOCK_MS) });
  }
  throw new RequestError('That code is not right, or was already used. Try the next one', 400);
};

export const removeTwoFactor = (account) => twoFactorModel.deleteOne({ account });

/**
 * The second step of a sign-in, after the password was right. Returns true when the
 * account may enter; otherwise it has already answered the request.
 */
export const passSecondStep = async (req, res, account) => {
  if (!(await isTwoFactorOn(account))) return true;
  if (!req.body?.code) {
    res.status(401).json({ success: false, needsCode: true, message: 'Enter the code from your authenticator app' });
    return false;
  }
  await redeemCode(account, req.body.code);
  return true;
};
