import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import mongoose from 'mongoose';

const JWT_ALGORITHM = 'HS256';
export const TOKEN_TTL = '7d';

/** Sign a session token that always carries an explicit role claim. */
export const signRoleToken = (payload, role) =>
  jwt.sign({ ...payload, role }, process.env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: TOKEN_TTL,
  });

/**
 * Verify a token and make sure it belongs to the expected portal.
 * Returns the decoded payload, or null when the token is invalid or for a different role.
 *
 * Patient tokens issued before role claims existed carry no role; they are still
 * accepted as patient tokens (but never as doctor/admin tokens) until they expire.
 */
export const verifyRoleToken = (token, expectedRole) => {
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
  } catch {
    return null;
  }
  if (!decoded || typeof decoded !== 'object') return null;

  const role = decoded.role ?? (expectedRole === 'user' ? 'user' : undefined);
  if (role !== expectedRole) return null;

  if (expectedRole === 'user' || expectedRole === 'doctor') {
    if (!decoded.id || !mongoose.Types.ObjectId.isValid(String(decoded.id))) return null;
  }
  return decoded;
};

/**
 * A fingerprint of the current admin password, carried in admin tokens. Changing
 * ADMIN_PASSWORD changes it, which signs out every older admin session.
 */
const adminStamp = () =>
  crypto.createHmac('sha256', String(process.env.JWT_SECRET)).update(`admin:${process.env.ADMIN_PASSWORD}`).digest('hex').slice(0, 24);

export const signAdminToken = (email) => signRoleToken({ email, pv: adminStamp() }, 'admin');

/** True only for a live admin token that matches the configured email and password. */
export const isAdminToken = (token) => {
  const decoded = verifyRoleToken(token, 'admin');
  const configured = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  return (
    Boolean(decoded && configured) &&
    String(decoded.email || '').trim().toLowerCase() === configured &&
    safeEqual(decoded.pv, adminStamp())
  );
};

/** Constant-time string comparison, safe against timing attacks on secrets. */
export const safeEqual = (a, b) => {
  const left = crypto.createHash('sha256').update(String(a ?? '')).digest();
  const right = crypto.createHash('sha256').update(String(b ?? '')).digest();
  return crypto.timingSafeEqual(left, right);
};
