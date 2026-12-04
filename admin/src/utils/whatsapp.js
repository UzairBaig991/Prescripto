export const buildPatientReminderWhatsAppUrl = (appointment) => {
  const rawPhone = appointment?.userData?.phone || '';
  const cleanedPhone = String(rawPhone).replace(/[^\d]/g, '');
  const patientName = appointment?.userData?.name || 'Patient';
  const doctorName = appointment?.docData?.name || 'your doctor';
  const date = appointment?.slotDate || '';
  const time = appointment?.slotTime || '';

  const text = `Hello ${patientName}, this is a friendly reminder from Prescripto about your upcoming appointment with ${doctorName} on ${date} at ${time}. Please reply if you need to reschedule.`;

  if (cleanedPhone && cleanedPhone.length >= 10) {
    return `https://wa.me/${cleanedPhone}?text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
};
