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

export const isWhatsAppCloudConfigured = () =>
  Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN);

export const isTwilioWhatsAppConfigured = () =>
  Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_WHATSAPP_FROM
  );

export const getWhatsAppProviderMode = () => {
  if (isWhatsAppCloudConfigured()) return 'meta_cloud_api';
  if (isTwilioWhatsAppConfigured()) return 'twilio_api';
  return 'direct_link';
};

export const buildWhatsAppDeepLink = (phone, message) => {
  const normalized = normalizeWhatsAppPhone(phone, process.env.DEFAULT_COUNTRY_CODE || DEFAULT_COUNTRY_CODE);
  const encoded = encodeURIComponent(String(message || '').trim());
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
};

const TOP_RULE = '══════════════════════════';
const DIVIDER = '──────────────────────────';

export const formatAppointmentConfirmationLetter = (appointment) => {
  const ref = appointment?.bookingRef || String(appointment?._id || '').slice(-8).toUpperCase();
  const patient = appointment?.userData || {};
  const doc = appointment?.docData || {};
  const clinic = [doc.address?.line1, doc.address?.line2].filter(Boolean).join(', ');
  const isVideo = appointment?.consultationType === 'video';
  const paymentLabel = appointment?.payment
    ? 'Paid'
    : appointment?.preVisitIntake?.preferredPaymentMethod === 'pay_online'
      ? 'Online (not paid yet)'
    : appointment?.preVisitIntake?.preferredPaymentMethod === 'upfront_express'
      ? 'Express check-in (pay on arrival)'
      : appointment?.preVisitIntake?.preferredPaymentMethod === 'insurance'
        ? 'Health Insurance'
        : 'Pay at clinic';
  const issuedOn = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return [
    TOP_RULE,
    '*PRESCRIPTO HEALTHCARE*',
    '_Official Appointment Confirmation Letter & Receipt_',
    TOP_RULE,
    `*Receipt / Booking Ref:* ${ref}`,
    `*Issued Date:* ${issuedOn}`,
    '*Status:* ✓ CONFIRMED',
    DIVIDER,
    '*1. PATIENT PARTICULARS*',
    `• Patient Name: ${patient.name || 'Patient'}`,
    patient.email ? `• Email: ${patient.email}` : null,
    patient.phone ? `• Phone / WA: ${patient.phone}` : null,
    '',
    '*2. CONSULTATION DETAILS*',
    `• Doctor: ${doc.name || 'Doctor'}${doc.degree ? ` (${doc.degree})` : ''}`,
    doc.speciality ? `• Speciality: ${doc.speciality}` : null,
    `• Date: ${appointment?.slotDate || 'TBD'}`,
    `• Time: ${appointment?.slotTime || 'TBD'}`,
    appointment?.dualPhaseTiming
      ? `• Visit Split: ${appointment.dualPhaseTiming.intakeStart}–${appointment.dualPhaseTiming.doctorStart} Intake | ${appointment.dualPhaseTiming.doctorStart}–${appointment.dualPhaseTiming.visitEnd} Doctor`
      : null,
    `• Mode: ${isVideo ? 'Video Consultation (Online)' : 'In-Clinic Visit'}`,
    isVideo && appointment?.meetingLink ? `• Video Room: ${appointment.meetingLink}` : null,
    clinic ? `• Clinic Address: ${clinic}` : null,
    appointment?.triage?.level && appointment.triage.level !== 'Routine'
      ? `• Priority Triage: ${appointment.triage.level}`
      : null,
    `• Reason / Notes: ${appointment?.reason || 'General consultation'}`,
    DIVIDER,
    '*3. FEE & PAYMENT RECEIPT*',
    `• Consultation Fee: Rs. ${appointment?.amount ?? 0}`,
    `• Payment Mode: ${paymentLabel}`,
    TOP_RULE,
    '_Authorized Electronic Confirmation — Prescripto Healthcare._',
    '_Please arrive 10 minutes early and present this confirmation receipt at reception._',
  ]
    .filter((line) => line !== null)
    .join('\n');
};

export const formatRescheduleLetter = (appointment, oldSlotDate, oldSlotTime) => {
  const ref = appointment?.bookingRef || String(appointment?._id || '').slice(-8).toUpperCase();
  return [
    '*PRESCRIPTO HEALTHCARE*',
    '_Appointment Rescheduled Notice_',
    DIVIDER,
    `*Booking Ref:* ${ref}`,
    `• Patient: ${appointment?.userData?.name || 'Patient'}`,
    `• Doctor: ${appointment?.docData?.name || 'Doctor'}`,
    `• Previous Slot: ${oldSlotDate} at ${oldSlotTime}`,
    `*• New Slot:* ${appointment?.slotDate} at ${appointment?.slotTime}`,
    DIVIDER,
    '_Your updated slot is confirmed._',
  ].join('\n');
};

export const formatCancellationLetter = (appointment, cancelledBy = 'patient') => {
  const ref = appointment?.bookingRef || String(appointment?._id || '').slice(-8).toUpperCase();
  return [
    '*PRESCRIPTO HEALTHCARE*',
    '_Appointment Cancellation Notice_',
    DIVIDER,
    `*Booking Ref:* ${ref}`,
    `• Patient: ${appointment?.userData?.name || 'Patient'}`,
    `• Doctor: ${appointment?.docData?.name || 'Doctor'}`,
    `• Original Slot: ${appointment?.slotDate} at ${appointment?.slotTime}`,
    `• Status: Cancelled (${cancelledBy})`,
    DIVIDER,
    '_You may book a new appointment anytime on Prescripto._',
  ].join('\n');
};

export const formatPrescriptionLetter = (appointment) => {
  const rx = appointment?.prescription || {};
  const doc = appointment?.docData || {};
  const meds = rx.medicines?.length
    ? rx.medicines.map((m, i) => `  ${i + 1}. ${m}`).join('\n')
    : '  None listed';

  return [
    '*PRESCRIPTO HEALTHCARE*',
    '_Official Digital Prescription (Rx)_',
    DIVIDER,
    `• Doctor: ${doc.name || 'Doctor'}${doc.degree ? ` (${doc.degree})` : ''}`,
    doc.speciality ? `• Speciality: ${doc.speciality}` : null,
    `• Patient: ${appointment?.userData?.name || 'Patient'}`,
    `• Visit Date: ${appointment?.slotDate || 'N/A'}`,
    DIVIDER,
    rx.diagnosis ? `*Diagnosis:* ${rx.diagnosis}` : null,
    '*Prescribed Medicines:*',
    meds,
    rx.notes ? `\n*Doctor Advice:*\n${rx.notes}` : null,
    rx.followUpDate ? `\n*Recommended Follow-up:* ${rx.followUpDate}` : null,
    DIVIDER,
    '_Issued electronically via Prescripto Healthcare._',
  ]
    .filter(Boolean)
    .join('\n');
};

export const formatReminderLetter = (appointment) => {
  const ref = appointment?.bookingRef || String(appointment?._id || '').slice(-8).toUpperCase();
  return [
    '*PRESCRIPTO HEALTHCARE*',
    '_Appointment Reminder_',
    DIVIDER,
    `Hello *${appointment?.userData?.name || 'Patient'}*,`,
    `This is a reminder for your upcoming visit:`,
    `• Booking Ref: ${ref}`,
    `• Doctor: ${appointment?.docData?.name || 'Doctor'}`,
    `• Date & Time: ${appointment?.slotDate} at ${appointment?.slotTime}`,
    appointment?.consultationType === 'video' && appointment?.meetingLink
      ? `• Video Link: ${appointment.meetingLink}`
      : null,
    DIVIDER,
    '_Please arrive 10 minutes early or reschedule online if needed._',
  ]
    .filter(Boolean)
    .join('\n');
};

export const sendWhatsAppMessage = async (rawPhone, message) => {
  const normalized = normalizeWhatsAppPhone(rawPhone, process.env.DEFAULT_COUNTRY_CODE || DEFAULT_COUNTRY_CODE);
  const deepLink = buildWhatsAppDeepLink(normalized, message);

  if (!normalized) {
    return { sent: false, mode: 'direct_link', phone: '', deepLink, reason: 'No valid phone number' };
  }

  // Provider 1: Meta WhatsApp Cloud API
  if (isWhatsAppCloudConfigured()) {
    try {
      const endpoint = `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: normalized,
          type: 'text',
          text: { body: String(message || '').slice(0, 3500) },
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.error('WhatsApp Cloud API error:', errorBody);
        return { sent: false, mode: 'direct_link', phone: normalized, deepLink, reason: errorBody };
      }

      return { sent: true, mode: 'meta_cloud_api', phone: normalized, deepLink };
    } catch (error) {
      console.error('WhatsApp Cloud API request failed:', error.message);
      return { sent: false, mode: 'direct_link', phone: normalized, deepLink, reason: error.message };
    }
  }

  // Provider 2: Twilio WhatsApp API
  if (isTwilioWhatsAppConfigured()) {
    try {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const fromNumber = process.env.TWILIO_WHATSAPP_FROM.startsWith('whatsapp:')
        ? process.env.TWILIO_WHATSAPP_FROM
        : `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`;
      const body = new URLSearchParams({
        From: fromNumber,
        To: `whatsapp:+${normalized}`,
        Body: String(message || '').slice(0, 1500),
      });

      const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.error('Twilio WhatsApp API error:', errorBody);
        return { sent: false, mode: 'direct_link', phone: normalized, deepLink, reason: errorBody };
      }

      return { sent: true, mode: 'twilio_api', phone: normalized, deepLink };
    } catch (error) {
      console.error('Twilio WhatsApp API request failed:', error.message);
      return { sent: false, mode: 'direct_link', phone: normalized, deepLink, reason: error.message };
    }
  }

  return { sent: false, mode: 'direct_link', phone: normalized, deepLink };
};

export const sendAppointmentConfirmationWhatsApp = (appointment) =>
  sendWhatsAppMessage(appointment?.userData?.phone, formatAppointmentConfirmationLetter(appointment));

export const sendAppointmentRescheduledWhatsApp = (appointment, oldDate, oldTime) =>
  sendWhatsAppMessage(appointment?.userData?.phone, formatRescheduleLetter(appointment, oldDate, oldTime));

export const sendAppointmentCancelledWhatsApp = (appointment, cancelledBy) =>
  sendWhatsAppMessage(appointment?.userData?.phone, formatCancellationLetter(appointment, cancelledBy));

export const sendPrescriptionWhatsApp = (appointment) =>
  sendWhatsAppMessage(appointment?.userData?.phone, formatPrescriptionLetter(appointment));

export const sendAppointmentReminderWhatsApp = (appointment) =>
  sendWhatsAppMessage(appointment?.userData?.phone, formatReminderLetter(appointment));
