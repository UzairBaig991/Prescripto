const DEFAULT_CLINIC_WHATSAPP = '923456745678';

export const getClinicWhatsAppNumber = () => {
  const configured = import.meta.env.VITE_CLINIC_WHATSAPP || DEFAULT_CLINIC_WHATSAPP;
  return String(configured).replace(/[^\d]/g, '') || DEFAULT_CLINIC_WHATSAPP;
};

export const buildWhatsAppUrl = (message, phoneNumber = '') => {
  const cleanedPhone = String(phoneNumber || '').replace(/[^\d]/g, '');
  const encodedText = encodeURIComponent(message || '');
  if (cleanedPhone) {
    return `https://wa.me/${cleanedPhone}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
};

export const buildClinicSupportWhatsAppUrl = (customMessage = '') => {
  const text =
    customMessage ||
    'Hello Prescripto Support, I would like assistance with booking or managing my appointment.';
  return buildWhatsAppUrl(text, getClinicWhatsAppNumber());
};

export const buildAppointmentWhatsAppUrl = (appointment, currencySymbol = 'Rs.') => {
  const doctorName = appointment?.docData?.name || 'Doctor';
  const speciality = appointment?.docData?.speciality || '';
  const date = appointment?.slotDate || '';
  const time = appointment?.slotTime || '';
  const fee = appointment?.amount ?? '';
  const lines = [
    '*Prescripto Appointment Details*',
    `Doctor: ${doctorName}${speciality ? ` (${speciality})` : ''}`,
    `Date: ${date}`,
    `Time: ${time}`,
    fee !== '' ? `Fee: ${currencySymbol} ${fee}` : null,
    appointment?.reason ? `Reason: ${appointment.reason}` : null,
  ].filter(Boolean);

  return buildWhatsAppUrl(lines.join('\n'));
};

export const buildPrescriptionWhatsAppUrl = (appointment) => {
  const rx = appointment?.prescription || {};
  const lines = [
    '*Prescripto Digital Prescription*',
    `Doctor: ${appointment?.docData?.name || 'Doctor'} (${appointment?.docData?.speciality || ''})`,
    `Visit Date: ${appointment?.slotDate || ''}`,
    rx.diagnosis ? `Diagnosis: ${rx.diagnosis}` : null,
    rx.medicines?.length ? `Medicines:\n${rx.medicines.map((m, i) => `${i + 1}. ${m}`).join('\n')}` : null,
    rx.notes ? `Doctor Advice: ${rx.notes}` : null,
    rx.followUpDate ? `Follow-up Date: ${rx.followUpDate}` : null,
  ].filter(Boolean);

  return buildWhatsAppUrl(lines.join('\n\n'));
};
