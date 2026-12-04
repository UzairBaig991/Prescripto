const DEFAULT_COUNTRY_CODE = '92';

export const normalizeWhatsAppPhone = (rawPhone, defaultCountryCode = DEFAULT_COUNTRY_CODE) => {
  if (!rawPhone) return '';
  let digits = String(rawPhone).replace(/[^\d]/g, '');
  if (!digits || /^0+$/.test(digits)) return '';

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length >= 10 && digits.length <= 12) {
    digits = `${defaultCountryCode}${digits.slice(1)}`;
  }

  if (digits.length < 10 || digits.length > 15 || /^0+$/.test(digits)) {
    return '';
  }
  return digits;
};

export const getPatientReminderWhatsAppInfo = (appointment) => {
  const defaultCode =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_DEFAULT_COUNTRY_CODE) ||
    DEFAULT_COUNTRY_CODE;
  const normalizedPhone = normalizeWhatsAppPhone(appointment?.userData?.phone, defaultCode);
  const patientName = appointment?.userData?.name || 'Patient';
  const doctorName = appointment?.docData?.name || 'your doctor';
  const date = appointment?.slotDate || '';
  const time = appointment?.slotTime || '';

  const message = `Hello ${patientName}, this is a friendly reminder from Prescripto about your upcoming appointment with ${doctorName} on ${date} at ${time}. Please reply if you need to reschedule.`;
  const encoded = encodeURIComponent(message);

  return {
    hasValidPhone: Boolean(normalizedPhone),
    phone: normalizedPhone,
    message,
    url: normalizedPhone ? `https://wa.me/${normalizedPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`,
  };
};

export const buildPatientReminderWhatsAppUrl = (appointment) =>
  getPatientReminderWhatsAppInfo(appointment).url;
