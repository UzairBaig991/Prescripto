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
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_CLINIC_WHATSAPP) || '';
  return normalizeWhatsAppPhone(configured);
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

export const buildClinicSupportWhatsAppUrl = (customMessage = '', recipientPhone = '') => {
  const text =
    String(customMessage || '').trim() ||
    'Hello Prescripto Support, I would like assistance with booking or managing my appointment.';
  const targetPhone = normalizeWhatsAppPhone(recipientPhone) || getClinicWhatsAppNumber();
  return buildWhatsAppUrl(text, targetPhone);
};

const DIVIDER = '━━━━━━━━━━━━━━━━━━━━━━━━';

export const formatAppointmentSummaryText = (appointment, currencySymbol = 'Rs.') => {
  const doctorName = appointment?.docData?.name || 'Doctor';
  const doctorDegree = appointment?.docData?.degree || '';
  const speciality = appointment?.docData?.speciality || '';
  const clinicAddress = [appointment?.docData?.address?.line1, appointment?.docData?.address?.line2]
    .filter(Boolean)
    .join(', ');
  const date = appointment?.slotDate || 'TBD';
  const time = appointment?.slotTime || 'TBD';
  const fee = appointment?.amount;
  const modeLabel =
    appointment?.consultationType === 'video' ? 'Video Consultation (Online)' : 'In-Clinic Visit';

  const lines = [
    '*PRESCRIPTO HEALTHCARE*',
    '_Official Appointment Confirmation Letter_',
    DIVIDER,
    appointment?.bookingRef ? `*Booking Ref:* ${appointment.bookingRef}` : null,
    '*Status:* CONFIRMED',
    DIVIDER,
    '*PATIENT DETAILS*',
    appointment?.userData?.name ? `• Name: ${appointment.userData.name}` : null,
    appointment?.userData?.email ? `• Email: ${appointment.userData.email}` : null,
    appointment?.userData?.phone ? `• Phone / WA: ${appointment.userData.phone}` : null,
    '',
    '*CONSULTATION DETAILS*',
    `• Doctor: ${doctorName}${doctorDegree ? ` (${doctorDegree})` : ''}${speciality ? ` — ${speciality}` : ''}`,
    `• Date: ${date}`,
    `• Time: ${time}`,
    `• Mode: ${modeLabel}`,
    appointment?.meetingLink ? `• Video Room: ${appointment.meetingLink}` : null,
    clinicAddress ? `• Clinic Address: ${clinicAddress}` : null,
    fee !== undefined && fee !== null ? `• Consultation Fee: ${currencySymbol} ${fee} (Pay at clinic)` : null,
    appointment?.reason ? `• Reason / Notes: ${appointment.reason}` : null,
    DIVIDER,
    '_Please arrive 10 minutes early and keep your Booking Ref handy._',
  ].filter((line) => line !== null);
  return lines.join('\n');
};

export const buildAppointmentWhatsAppUrl = (appointment, currencySymbol = 'Rs.', recipientPhone = '') => {
  return buildWhatsAppUrl(formatAppointmentSummaryText(appointment, currencySymbol), recipientPhone);
};

export const formatPrescriptionSummaryText = (appointment) => {
  const rx = appointment?.prescription || {};
  const lines = [
    '*PRESCRIPTO HEALTHCARE*',
    '_Official Digital Prescription (Rx)_',
    DIVIDER,
    `• Doctor: ${appointment?.docData?.name || 'Doctor'}${appointment?.docData?.speciality ? ` (${appointment.docData.speciality})` : ''}`,
    appointment?.userData?.name ? `• Patient: ${appointment.userData.name}` : null,
    `• Visit Date: ${appointment?.slotDate || 'N/A'}`,
    DIVIDER,
    rx.diagnosis ? `*Diagnosis:* ${rx.diagnosis}` : null,
    rx.medicines?.length
      ? `*Prescribed Medicines:*\n${rx.medicines.map((m, i) => `  ${i + 1}. ${m}`).join('\n')}`
      : null,
    rx.notes ? `*Doctor Advice:* ${rx.notes}` : null,
    rx.followUpDate ? `*Recommended Follow-up:* ${rx.followUpDate}` : null,
    DIVIDER,
    '_Issued electronically via Prescripto Healthcare._',
  ].filter(Boolean);
  return lines.join('\n');
};

export const buildPrescriptionWhatsAppUrl = (appointment, recipientPhone = '') => {
  return buildWhatsAppUrl(formatPrescriptionSummaryText(appointment), recipientPhone);
};
