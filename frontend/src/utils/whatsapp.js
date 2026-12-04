const DEFAULT_CLINIC_WHATSAPP = '923456745678';
const DEFAULT_COUNTRY_CODE = '92';

export const normalizeWhatsAppPhone = (rawPhone, defaultCountryCode = DEFAULT_COUNTRY_CODE) => {
  if (!rawPhone) return '';
  let digits = String(rawPhone).replace(/[^\d]/g, '');
  if (!digits || /^0+$/.test(digits)) return '';

  // Strip international 00 prefix (e.g. 0092... -> 92...)
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length >= 10 && digits.length <= 12) {
    // Convert local leading 0 (e.g. 03001234567 -> 923001234567)
    digits = `${defaultCountryCode}${digits.slice(1)}`;
  }

  // WhatsApp requires 10 to 15 digits in E.164 format without '+'
  if (digits.length < 10 || digits.length > 15 || /^0+$/.test(digits)) {
    return '';
  }
  return digits;
};

export const getClinicWhatsAppNumber = () => {
  const configured =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_CLINIC_WHATSAPP) ||
    DEFAULT_CLINIC_WHATSAPP;
  return normalizeWhatsAppPhone(configured) || DEFAULT_CLINIC_WHATSAPP;
};

export const formatDisplayPhone = (digits) => {
  if (!digits) return '';
  return `+${digits}`;
};

export const buildWhatsAppUrl = (message, phoneNumber = '') => {
  const normalizedPhone = normalizeWhatsAppPhone(phoneNumber);
  const encodedText = encodeURIComponent(String(message || '').trim());
  if (normalizedPhone) {
    return `https://wa.me/${normalizedPhone}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
};

export const buildClinicSupportWhatsAppUrl = (customMessage = '') => {
  const text =
    String(customMessage || '').trim() ||
    'Hello Prescripto Support, I would like assistance with booking or managing my appointment.';
  return buildWhatsAppUrl(text, getClinicWhatsAppNumber());
};

export const formatAppointmentSummaryText = (appointment, currencySymbol = 'Rs.') => {
  const doctorName = appointment?.docData?.name || 'Doctor';
  const speciality = appointment?.docData?.speciality || '';
  const date = appointment?.slotDate || 'TBD';
  const time = appointment?.slotTime || 'TBD';
  const fee = appointment?.amount;
  const lines = [
    '*Prescripto Appointment Details*',
    `Doctor: ${doctorName}${speciality ? ` (${speciality})` : ''}`,
    `Date: ${date}`,
    `Time: ${time}`,
    fee !== undefined && fee !== null ? `Fee: ${currencySymbol} ${fee}` : null,
    appointment?.reason ? `Reason: ${appointment.reason}` : null,
  ].filter(Boolean);
  return lines.join('\n');
};

export const buildAppointmentWhatsAppUrl = (appointment, currencySymbol = 'Rs.') => {
  return buildWhatsAppUrl(formatAppointmentSummaryText(appointment, currencySymbol));
};

export const formatPrescriptionSummaryText = (appointment) => {
  const rx = appointment?.prescription || {};
  const lines = [
    '*Prescripto Digital Prescription*',
    `Doctor: ${appointment?.docData?.name || 'Doctor'}${appointment?.docData?.speciality ? ` (${appointment.docData.speciality})` : ''}`,
    `Visit Date: ${appointment?.slotDate || 'N/A'}`,
    rx.diagnosis ? `Diagnosis: ${rx.diagnosis}` : null,
    rx.medicines?.length
      ? `Medicines:\n${rx.medicines.map((m, i) => `${i + 1}. ${m}`).join('\n')}`
      : null,
    rx.notes ? `Doctor Advice: ${rx.notes}` : null,
    rx.followUpDate ? `Follow-up Date: ${rx.followUpDate}` : null,
  ].filter(Boolean);
  return lines.join('\n\n');
};

export const buildPrescriptionWhatsAppUrl = (appointment) => {
  return buildWhatsAppUrl(formatPrescriptionSummaryText(appointment));
};
