import appointmentModel from '../models/appointmentModel.js';
import notificationModel from '../models/notificationModel.js';
import { escapeHtml, sendAppointmentReminderEmail, sendEmail } from './emailConfig.js';

const HOUR_MS = 60 * 60 * 1000;
export const REMINDER_LEAD_MS = 24 * HOUR_MS;
// A visit booked very recently already got a confirmation; don't follow it with a reminder.
export const MIN_BOOKING_AGE_MS = 2 * HOUR_MS;
const FOLLOW_UP_LEAD_DAYS = 3;
const DEFAULT_INTERVAL_MS = 15 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');
export const localDateKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * Slot dates/times are stored as the clinic's local wall-clock time, so they are
 * interpreted in the server's timezone. Set TZ (e.g. TZ=Asia/Karachi) on the
 * server so it matches the clinic.
 */
export const slotStartTime = (slotDate, slotTime) => {
  const [y, m, d] = String(slotDate || '').split('-').map(Number);
  const [hh, mm] = String(slotTime || '').split(':').map(Number);
  if (![y, m, d, hh, mm].every(Number.isFinite)) return null;
  return new Date(y, m - 1, d, hh, mm, 0, 0);
};

/** Pure rule: should this appointment get its automatic reminder right now? */
export const isReminderDue = (appointment, now = new Date()) => {
  if (!appointment || appointment.cancelled || appointment.isCompleted || appointment.reminderSentAt) return false;
  const start = slotStartTime(appointment.slotDate, appointment.slotTime);
  if (!start) return false;
  const untilStart = start.getTime() - now.getTime();
  if (untilStart <= 0 || untilStart > REMINDER_LEAD_MS) return false;
  const bookedAt = Number(appointment.date) || 0;
  return now.getTime() - bookedAt >= MIN_BOOKING_AGE_MS;
};

const formatWhen = (appointment) => {
  const start = slotStartTime(appointment.slotDate, appointment.slotTime);
  if (!start) return `${appointment.slotDate} at ${appointment.slotTime}`;
  const isToday = localDateKey(start) === localDateKey(new Date());
  return `${isToday ? 'today' : 'tomorrow'} at ${appointment.slotTime}`;
};

/** One scheduler pass. Returns how many reminders were sent. */
export const runReminderPass = async (now = new Date()) => {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const candidates = await appointmentModel
    .find({
      slotDate: { $in: [localDateKey(now), localDateKey(tomorrow)] },
      cancelled: false,
      isCompleted: false,
      reminderSentAt: null,
    })
    .limit(500);

  let sent = 0;
  for (const candidate of candidates) {
    if (!isReminderDue(candidate, now)) continue;

    // Claim atomically so restarts or several server instances never double-send.
    const appointment = await appointmentModel.findOneAndUpdate(
      { _id: candidate._id, reminderSentAt: null, cancelled: false, isCompleted: false },
      { reminderSentAt: now },
      { returnDocument: 'after' }
    );
    if (!appointment) continue;

    const doctorName = appointment.docData?.name || 'your doctor';
    const mode = appointment.consultationType === 'video' ? 'video consultation' : 'clinic visit';
    await notificationModel
      .create({
        userId: String(appointment.userId),
        title: `Reminder: ${mode} ${formatWhen(appointment)}`,
        message: `Your appointment with ${doctorName} is ${formatWhen(appointment)}. ${
          appointment.consultationType === 'video'
            ? 'Join from My Appointments a few minutes early.'
            : 'Please arrive 10 minutes early.'
        } Need to change it? Reschedule from My Appointments.`,
        type: 'reminder',
      })
      .catch(() => {});
    await sendAppointmentReminderEmail(appointment).catch(() => {});
    sent += 1;
  }
  return sent;
};

/** Tell patients when the return visit their doctor asked for is close and not booked yet. */
export const runFollowUpPass = async (now = new Date()) => {
  const soon = new Date(now);
  soon.setDate(soon.getDate() + FOLLOW_UP_LEAD_DAYS);
  const due = await appointmentModel
    .find({
      isCompleted: true,
      cancelled: false,
      followUpRemindedAt: null,
      'prescription.followUpDate': { $gte: localDateKey(now), $lte: localDateKey(soon) },
    })
    .limit(200);

  let sent = 0;
  for (const candidate of due) {
    const visit = await appointmentModel.findOneAndUpdate(
      { _id: candidate._id, followUpRemindedAt: null },
      { followUpRemindedAt: now },
      { returnDocument: 'after' }
    );
    if (!visit) continue;
    const alreadyBooked = await appointmentModel.exists({
      userId: visit.userId,
      memberId: visit.memberId || { $in: ['', null] },
      docId: visit.docId,
      cancelled: false,
      isCompleted: false,
      slotDate: { $gte: localDateKey(now) },
    });
    if (alreadyBooked) continue;
    const name = visit.userData?.name || 'you';
    const doctor = visit.docData?.name || 'Your doctor';
    const date = visit.prescription.followUpDate;
    await notificationModel
      .create({
        userId: String(visit.userId),
        title: 'Time for a follow-up visit',
        message: `${doctor} asked to see ${name} again around ${date}. No visit is booked yet.`,
        type: 'reminder',
      })
      .catch(() => {});
    await sendEmail({
      to: visit.userData?.email,
      subject: `Follow-up visit with ${doctor}`,
      title: 'Time for a follow-up visit',
      bodyHtml: `<p>${escapeHtml(doctor)} asked to see ${escapeHtml(name)} again around <strong>${escapeHtml(date)}</strong>, and no visit is booked yet. Sign in to choose a time.</p>`,
    }).catch(() => {});
    sent += 1;
  }
  return sent;
};

/** Start the background scheduler. Disable with REMINDERS_ENABLED=false. */
export const startReminderScheduler = ({ intervalMs = DEFAULT_INTERVAL_MS } = {}) => {
  if (String(process.env.REMINDERS_ENABLED || 'true').toLowerCase() === 'false') {
    console.log('Automatic appointment reminders are disabled (REMINDERS_ENABLED=false).');
    return () => {};
  }

  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const sent = (await runReminderPass()) + (await runFollowUpPass());
      if (sent > 0) console.log(`Sent ${sent} automatic appointment reminder(s).`);
    } catch (error) {
      console.error('Reminder pass failed:', error.message);
    } finally {
      running = false;
    }
  };

  const firstRun = setTimeout(tick, 30 * 1000);
  const timer = setInterval(tick, intervalMs);
  firstRun.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(firstRun);
    clearInterval(timer);
  };
};
