import nodemailer from 'nodemailer';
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
  const doctorName = appointment?.docData?.name || 'Doctor';
  const speciality = appointment?.docData?.speciality || '';
  const fee = appointment?.amount ?? '';
  return sendEmail({
    to: email,
    subject: `Appointment Confirmed with ${doctorName} (${appointment.slotDate})`,
    title: 'Appointment Confirmation',
    bodyHtml: `
      <p>Hello <strong>${escapeHtml(userName)}</strong>,</p>
      <p>Your appointment has been confirmed:</p>
      <ul style="padding-left: 18px;">
        <li><strong>Doctor:</strong> ${escapeHtml(doctorName)}${speciality ? ` (${escapeHtml(speciality)})` : ''}</li>
        <li><strong>Date:</strong> ${escapeHtml(appointment.slotDate)}</li>
        <li><strong>Time:</strong> ${escapeHtml(appointment.slotTime)}</li>
        <li><strong>Consultation Fee:</strong> Rs. ${escapeHtml(fee)} (Pay at clinic)</li>
        ${appointment.reason ? `<li><strong>Reason:</strong> ${escapeHtml(appointment.reason)}</li>` : ''}
      </ul>
      <p>You can reschedule or cancel anytime from <strong>My Appointments</strong>.</p>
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

export {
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
};
