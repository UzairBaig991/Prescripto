import crypto from 'crypto';

// Booking references (PRS-YYYYMMDD-XXXX) are short and guessable, so they are
// never enough on their own to prove a document is genuine. Each appointment
// also gets a verification code: an HMAC of its id and booking reference.
// It needs no database column, works for existing appointments, and cannot be
// forged without the server secret.
const verificationSecret = () => {
  const base = process.env.VERIFICATION_SECRET || process.env.JWT_SECRET || '';
  // Derive a purpose-specific key so the JWT secret itself is never used directly.
  return crypto.createHmac('sha256', base).update('prescripto:document-verification:v1').digest();
};

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I look-alikes
export const VERIFICATION_CODE_LENGTH = 8;

export const computeVerificationCode = (appointmentId, bookingRef) => {
  if (!appointmentId || !bookingRef) return '';
  const digest = crypto
    .createHmac('sha256', verificationSecret())
    .update(`${String(appointmentId)}:${String(bookingRef).toUpperCase()}`)
    .digest();
  let code = '';
  for (let i = 0; i < VERIFICATION_CODE_LENGTH; i += 1) {
    code += CODE_ALPHABET[digest[i] % CODE_ALPHABET.length];
  }
  return code;
};

export const normalizeVerificationCode = (value) =>
  String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, VERIFICATION_CODE_LENGTH);

export const isValidVerificationCode = (appointmentId, bookingRef, candidate) => {
  const expected = computeVerificationCode(appointmentId, bookingRef);
  const given = normalizeVerificationCode(candidate);
  if (!expected || given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given));
};

/** Mask a patient name to initials, e.g. "Uzair Ahmed Baig" -> "U. A. B." */
export const maskPatientName = (name) => {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3);
  return parts.length ? parts.map((part) => `${part[0].toUpperCase()}.`).join(' ') : 'Patient';
};

/**
 * The only details a third party (pharmacist, employer, insurer) sees.
 * No contact details, medicines, diagnosis or notes are ever included.
 */
export const buildVerificationSummary = (appointment) => {
  const status = appointment.cancelled ? 'cancelled' : appointment.isCompleted ? 'completed' : 'scheduled';
  const issuedAt = appointment.prescription?.issuedAt || null;
  return {
    bookingRef: appointment.bookingRef,
    status,
    patientInitials: maskPatientName(appointment.userData?.name),
    doctorName: appointment.docData?.name || 'Prescripto doctor',
    speciality: appointment.docData?.speciality || '',
    slotDate: appointment.slotDate,
    slotTime: appointment.slotTime,
    consultationType: appointment.consultationType === 'video' ? 'video' : 'in-person',
    paid: Boolean(appointment.payment),
    prescriptionIssued: Boolean(issuedAt),
    prescriptionIssuedAt: issuedAt,
  };
};
