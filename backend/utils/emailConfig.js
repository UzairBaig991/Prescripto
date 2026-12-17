import nodemailer from 'nodemailer';
import { METHOD_LABELS, formatRs } from './billing.js';
import 'dotenv/config';
import { escapeHtml, wrapEmailTemplate } from './emailTemplates.js';

const isEmailConfigured = () => Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);

const createTransporter = () => {
  if (!isEmailConfigured()) return null;

  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }

  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
};

const sendEmail = async ({ to, subject, title, bodyHtml }) => {
  if (!to || !isEmailConfigured()) {
    return { sent: false, skipped: true, reason: 'SMTP not configured' };
  }

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `Prescripto Healthcare <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html: wrapEmailTemplate(title || subject, bodyHtml),
    });
    return { sent: true, skipped: false };
  } catch (error) {
    console.error(`Email send failed (${subject}):`, error.message);
    return { sent: false, skipped: false, reason: error.message };
  }
};

const verifyEmailConnection = async () => {
  if (!isEmailConfigured()) {
    return { configured: false, verified: false, reason: 'EMAIL_USER or EMAIL_PASS is not set' };
  }
  try {
    const transporter = createTransporter();
    await transporter.verify();
    return { configured: true, verified: true, user: process.env.EMAIL_USER };
  } catch (error) {
    return { configured: true, verified: false, user: process.env.EMAIL_USER, reason: error.message };
  }
};

const sendDoctorWelcomeEmail = async (doctorEmail, doctorName, password) => {
  const result = await sendEmail({
    to: doctorEmail,
    subject: 'Welcome to Prescripto - Doctor Account Created',
    title: 'Doctor Portal Account Ready',
    bodyHtml: `
      <p>Hello <strong>Dr. ${escapeHtml(doctorName)}</strong>,</p>
      <p>Your doctor account has been created on Prescripto.</p>
      <p><strong>Email:</strong> ${escapeHtml(doctorEmail)}<br/>
      <strong>Temporary Password:</strong> ${escapeHtml(password)}</p>
      <p>Please sign in to the Doctor Portal and update your password from <strong>My Profile</strong>.</p>
    `,
  });
  return result.sent;
};

const sendPatientWelcomeEmail = async (userEmail, userName) =>
  sendEmail({
    to: userEmail,
    subject: 'Welcome to Prescripto Healthcare',
    title: 'Your Patient Account is Ready',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(userName)}</strong>,</p>
      <p>Welcome to Prescripto! You can now browse verified specialists, book live appointment slots, manage your medical profile, and access digital prescriptions anytime.</p>
    `,
  });

const sendAppointmentConfirmationEmail = async (appointment) => {
  const email = appointment?.userData?.email;
  const userName = appointment?.userData?.name || 'Patient';
  const userPhone = appointment?.userData?.phone || 'Not provided';
  const doctorName = appointment?.docData?.name || 'Doctor';
  const doctorDegree = appointment?.docData?.degree || '';
  const speciality = appointment?.docData?.speciality || '';
  const clinicAddress = [appointment?.docData?.address?.line1, appointment?.docData?.address?.line2]
    .filter(Boolean)
    .join(', ');
  const fee = appointment?.amount ?? '';
  const bookingRef = appointment?.bookingRef || String(appointment?._id || '').slice(-8).toUpperCase();
  const isVideo = appointment?.consultationType === 'video';
  const modeLabel = isVideo ? 'Video Consultation (Online)' : 'In-Clinic Visit';

  return sendEmail({
    to: email,
    subject: `Appointment Confirmation [${bookingRef}] — ${doctorName} (${appointment.slotDate})`,
    title: `Appointment Confirmation Form · Ref ${bookingRef}`,
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(userName)}</strong>,</p>
      <p>Your appointment with Prescripto Healthcare has been <strong>confirmed</strong>. Below is your complete booking confirmation form:</p>

      <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px; border: 1px solid #e5e7eb;">
        <tr style="background: #f3f4f6;">
          <td style="padding: 10px 12px; font-weight: bold; width: 40%; border-bottom: 1px solid #e5e7eb;">Booking Reference</td>
          <td style="padding: 10px 12px; font-weight: bold; color: #5f6FFF; border-bottom: 1px solid #e5e7eb;">${escapeHtml(bookingRef)}</td>
        </tr>
        <tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Status</td>
          <td style="padding: 9px 12px; color: #15803d; font-weight: bold; border-bottom: 1px solid #e5e7eb;">Confirmed</td>
        </tr>
        <tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Patient Name</td>
          <td style="padding: 9px 12px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(userName)}</td>
        </tr>
        <tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Patient Email</td>
          <td style="padding: 9px 12px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(email || 'Not provided')}</td>
        </tr>
        <tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Phone / WhatsApp</td>
          <td style="padding: 9px 12px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(userPhone)}</td>
        </tr>
        <tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Doctor</td>
          <td style="padding: 9px 12px; font-weight: bold; border-bottom: 1px solid #e5e7eb;">${escapeHtml(doctorName)}${doctorDegree ? ` (${escapeHtml(doctorDegree)})` : ''}${speciality ? ` — ${escapeHtml(speciality)}` : ''}</td>
        </tr>
        <tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Date &amp; Time</td>
          <td style="padding: 9px 12px; font-weight: bold; border-bottom: 1px solid #e5e7eb;">${escapeHtml(appointment.slotDate)} at ${escapeHtml(appointment.slotTime)}</td>
        </tr>
        <tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Consultation Mode</td>
          <td style="padding: 9px 12px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(modeLabel)}</td>
        </tr>
        ${
          isVideo && appointment.meetingLink
            ? `<tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Video Call Link</td>
          <td style="padding: 9px 12px; border-bottom: 1px solid #e5e7eb;"><a href="${escapeHtml(appointment.meetingLink)}" style="color: #5f6FFF;">Join Video Consultation</a></td>
        </tr>`
            : ''
        }
        ${
          clinicAddress
            ? `<tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Clinic Address</td>
          <td style="padding: 9px 12px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(clinicAddress)}</td>
        </tr>`
            : ''
        }
        <tr>
          <td style="padding: 9px 12px; color: #4b5563; border-bottom: 1px solid #e5e7eb;">Consultation Fee</td>
          <td style="padding: 9px 12px; font-weight: bold; border-bottom: 1px solid #e5e7eb;">Rs. ${escapeHtml(fee)} (${appointment.payment ? 'Paid' : 'Not paid yet'})</td>
        </tr>
        <tr>
          <td style="padding: 9px 12px; color: #4b5563;">Reason / Symptoms</td>
          <td style="padding: 9px 12px;">${escapeHtml(appointment.reason || 'General consultation')}</td>
        </tr>
      </table>

      <p>Please keep your Booking Reference (<strong>${escapeHtml(bookingRef)}</strong>) handy for your visit. You can reschedule or cancel anytime from <strong>My Appointments</strong>.</p>
    `,
  });
};

const sendAppointmentRescheduledEmail = async (appointment, oldSlotDate, oldSlotTime) => {
  const email = appointment?.userData?.email;
  const userName = appointment?.userData?.name || 'Patient';
  const doctorName = appointment?.docData?.name || 'Doctor';
  return sendEmail({
    to: email,
    subject: `Appointment Rescheduled with ${doctorName}`,
    title: 'Appointment Rescheduled',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(userName)}</strong>,</p>
      <p>Your appointment with <strong>${escapeHtml(doctorName)}</strong> has been rescheduled:</p>
      <p><strong>Previous:</strong> ${escapeHtml(oldSlotDate)} at ${escapeHtml(oldSlotTime)}<br/>
      <strong>New Time:</strong> ${escapeHtml(appointment.slotDate)} at ${escapeHtml(appointment.slotTime)}</p>
    `,
  });
};

const sendAppointmentCancelledEmail = async (appointment, cancelledBy = 'patient') => {
  const email = appointment?.userData?.email;
  const userName = appointment?.userData?.name || 'Patient';
  const doctorName = appointment?.docData?.name || 'Doctor';
  return sendEmail({
    to: email,
    subject: `Appointment Cancelled - ${doctorName} (${appointment.slotDate})`,
    title: 'Appointment Cancelled',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(userName)}</strong>,</p>
      <p>Your appointment with <strong>${escapeHtml(doctorName)}</strong> on <strong>${escapeHtml(appointment.slotDate)}</strong> at <strong>${escapeHtml(appointment.slotTime)}</strong> has been cancelled (${escapeHtml(cancelledBy)}).</p>
      <p>You can book a new time slot whenever convenient.</p>
    `,
  });
};

const sendPrescriptionEmail = async (appointment) => {
  const email = appointment?.userData?.email;
  const userName = appointment?.userData?.name || 'Patient';
  const doctorName = appointment?.docData?.name || 'Doctor';
  const rx = appointment?.prescription || {};
  const medicinesHtml = rx.medicines?.length
    ? `<ul>${rx.medicines.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}</ul>`
    : '<p>None listed.</p>';

  return sendEmail({
    to: email,
    subject: `Digital Prescription from ${doctorName}`,
    title: 'Visit Summary & Digital Prescription',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(userName)}</strong>,</p>
      <p>Your visit with <strong>${escapeHtml(doctorName)}</strong> on <strong>${escapeHtml(appointment.slotDate)}</strong> is complete.</p>
      ${rx.diagnosis ? `<p><strong>Diagnosis:</strong> ${escapeHtml(rx.diagnosis)}</p>` : ''}
      <p><strong>Prescribed Medicines:</strong></p>
      ${medicinesHtml}
      ${rx.notes ? `<p><strong>Doctor Advice:</strong> ${escapeHtml(rx.notes)}</p>` : ''}
      ${rx.followUpDate ? `<p><strong>Recommended Follow-up:</strong> ${escapeHtml(rx.followUpDate)}</p>` : ''}
      <p>You can also view, print, or share this prescription anytime from <strong>My Appointments</strong>.</p>
    `,
  });
};

const sendAppointmentReminderEmail = async (appointment) => {
  const email = appointment?.userData?.email;
  const userName = appointment?.userData?.name || 'Patient';
  const doctorName = appointment?.docData?.name || 'Doctor';
  return sendEmail({
    to: email,
    subject: `Reminder: Upcoming Appointment with ${doctorName}`,
    title: 'Appointment Reminder',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(userName)}</strong>,</p>
      <p>This is a friendly reminder about your upcoming appointment:</p>
      <p><strong>Doctor:</strong> ${escapeHtml(doctorName)}<br/>
      <strong>Date:</strong> ${escapeHtml(appointment.slotDate)}<br/>
      <strong>Time:</strong> ${escapeHtml(appointment.slotTime)}</p>
      <p>Please arrive 10 minutes early or reschedule online if your plans change.</p>
    `,
  });
};

const sendPasswordResetEmail = async (userEmail, userName, resetUrl, expiresInMinutes) =>
  sendEmail({
    to: userEmail,
    subject: 'Reset your Prescripto password',
    title: 'Password Reset Request',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(userName)}</strong>,</p>
      <p>We received a request to reset the password for your Prescripto account. Use the button below to choose a new password. The link expires in <strong>${escapeHtml(expiresInMinutes)} minutes</strong> and can be used once.</p>
      <p style="margin:24px 0;"><a href="${escapeHtml(resetUrl)}" style="background:#5f6fff;color:#ffffff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600;">Reset my password</a></p>
      <p style="font-size:12px;color:#64748b;">If the button doesn't work, copy this link into your browser:<br/>${escapeHtml(resetUrl)}</p>
      <p style="font-size:12px;color:#64748b;">Didn't ask for this? You can safely ignore this email; your password won't change.</p>
    `,
  });

const sendPasswordChangedEmail = async (userEmail, userName) =>
  sendEmail({
    to: userEmail,
    subject: 'Your Prescripto password was changed',
    title: 'Password Changed',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(userName)}</strong>,</p>
      <p>The password for your Prescripto account was just changed, and all other signed-in devices were signed out.</p>
      <p>If this wasn't you, reset your password immediately using <strong>Forgot password?</strong> on the sign-in page and contact our support team.</p>
    `,
  });

const sendContactReceivedEmail = async ({ name, email, subject }) =>
  sendEmail({
    to: email,
    subject: `We received your message: ${subject}`,
    title: 'Support Inquiry Received',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(name)}</strong>,</p>
      <p>Thank you for contacting Prescripto Healthcare regarding "<strong>${escapeHtml(subject)}</strong>". Our support team has received your message and will reply shortly.</p>
    `,
  });

const paymentRows = (payment, appointment) => `
  <p><strong>Booking:</strong> ${escapeHtml(payment.bookingRef)}<br/>
  <strong>Doctor:</strong> ${escapeHtml(payment.doctorName)}<br/>
  <strong>Visit:</strong> ${escapeHtml(appointment.slotDate)} at ${escapeHtml(appointment.slotTime)}<br/>
  <strong>Method:</strong> ${escapeHtml(METHOD_LABELS[payment.method] || payment.method)}<br/>
  <strong>Amount:</strong> ${escapeHtml(formatRs(payment.amount))}</p>`;

const sendPaymentReceiptEmail = async (payment, appointment) =>
  sendEmail({
    to: appointment?.userData?.email,
    subject: `Payment receipt ${payment.receiptNo}`,
    title: 'Payment Received',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(payment.patientName)}</strong>,</p>
      <p>We have received your payment. Your receipt number is <strong>${escapeHtml(payment.receiptNo)}</strong>.</p>
      ${paymentRows(payment, appointment)}
      ${
        appointment.cancelled
          ? '<p>This visit was cancelled, so the clinic will arrange a refund.</p>'
          : `<p><strong>Remaining balance:</strong> ${escapeHtml(formatRs(appointment.billing?.balance))}</p>`
      }
      <p>You can view and print your receipts anytime from <strong>Billing</strong>.</p>
    `,
  });

const sendPaymentRejectedEmail = async (payment, appointment) =>
  sendEmail({
    to: appointment?.userData?.email,
    subject: 'We could not verify your payment',
    title: 'Payment Not Verified',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(payment.patientName)}</strong>,</p>
      <p>We could not match the payment you reported:</p>
      ${paymentRows(payment, appointment)}
      <p><strong>Reason:</strong> ${escapeHtml(payment.rejectionReason)}</p>
      <p>Your appointment is not affected. You can submit the payment again from <strong>My Appointments</strong> or pay at the clinic.</p>
    `,
  });

const sendRefundEmail = async (refund, appointment) =>
  sendEmail({
    to: appointment?.userData?.email,
    subject: `Refund ${refund.receiptNo}`,
    title: 'Refund Issued',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(refund.patientName)}</strong>,</p>
      <p>A refund has been issued for your visit:</p>
      ${paymentRows(refund, appointment)}
      ${refund.method === 'card_online' ? '<p>Card refunds usually take 5 to 10 days to appear on your statement.</p>' : ''}
    `,
  });

export {
  sendPaymentReceiptEmail,
  sendPaymentRejectedEmail,
  sendRefundEmail,
  escapeHtml,
  isEmailConfigured,
  verifyEmailConnection,
  sendEmail,
  sendDoctorWelcomeEmail,
  sendPatientWelcomeEmail,
  sendAppointmentConfirmationEmail,
  sendAppointmentRescheduledEmail,
  sendAppointmentCancelledEmail,
  sendPrescriptionEmail,
  sendAppointmentReminderEmail,
  sendContactReceivedEmail,
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
};
