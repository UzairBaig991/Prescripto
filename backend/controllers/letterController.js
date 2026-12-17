import crypto from 'crypto';
import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import letterModel, { LETTER_TYPES } from '../models/letterModel.js';
import notificationModel from '../models/notificationModel.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { getPatientAppUrl } from '../utils/passwordReset.js';
import { localDateKey } from '../utils/reminderScheduler.js';
import { isValidVerificationCode, maskPatientName } from '../utils/verification.js';

export const LETTER_REF_PATTERN = /^LTR-\d{8}-[A-F0-9]{8}$/;
const MAX_LEAVE_DAYS = 90;
const TITLES = { sick_leave: 'Sick leave certificate', fitness: 'Fitness certificate', referral: 'Referral letter' };

const readDate = (value, label) => {
  const day = String(value || '');
  const date = new Date(`${day}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(date.getTime()) || !date.toISOString().startsWith(day)) {
    throw new RequestError(`Please choose ${label}`, 400);
  }
  return day;
};
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

const letterView = (letter) => {
  const view = letter.toJSON();
  for (const field of ['requestId', 'docId', 'userId', '__v']) delete view[field];
  return { ...view, title: TITLES[letter.type], verifyUrl: `${getPatientAppUrl()}/verify/${letter.ref}?code=${letter.verificationCode}` };
};

/** Only the doctor who saw the patient may write about that visit. */
const doctorsVisit = async (req) => {
  const visit = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await appointmentModel.findOne({ _id: req.params.id, docId: req.docId, cancelled: false })
    : null;
  if (!visit) throw new RequestError('Visit not found', 404);
  return visit;
};

const readDetails = (type, body, visit) => {
  const details = { fromDate: '', toDate: '', referTo: '', body: String(body?.body || '').trim().slice(0, 1500) };
  if (type === 'sick_leave') {
    details.fromDate = readDate(body?.fromDate, 'the first day of leave');
    details.toDate = readDate(body?.toDate, 'the last day of leave');
    if (details.toDate < details.fromDate) throw new RequestError('The last day must not be before the first day', 400);
    if (daysBetween(details.fromDate, details.toDate) >= MAX_LEAVE_DAYS) {
      throw new RequestError(`Leave can be at most ${MAX_LEAVE_DAYS} days in one certificate`, 400);
    }
    if (Math.abs(daysBetween(visit.slotDate, details.fromDate)) > 30) throw new RequestError('Leave must start within 30 days of the visit', 400);
  } else if (type === 'fitness') {
    details.fromDate = readDate(body?.fromDate, 'the date they are fit from');
  } else {
    details.referTo = String(body?.referTo || '').trim().slice(0, 120);
    if (details.referTo.length < 2) throw new RequestError('Please enter who you are referring them to', 400);
    if (details.body.length < 5) throw new RequestError('Please write the reason for the referral', 400);
  }
  return details;
};

export const listVisitLetters = route(async (req, res) => {
  const visit = await doctorsVisit(req);
  const letters = await letterModel.find({ appointmentId: String(visit._id), docId: req.docId }).sort({ createdAt: -1 });
  res.json({ success: true, letters: letters.map(letterView) });
});

export const createLetter = route(async (req, res) => {
  const visit = await doctorsVisit(req);
  if (!visit.isCompleted && visit.queueStatus !== 'with_doctor') {
    throw new RequestError('Please see the patient first: call them in or complete the visit');
  }
  const type = String(req.body?.type || '');
  if (!LETTER_TYPES.includes(type)) throw new RequestError('Please choose a kind of letter', 400);
  const requestId = String(req.body?.requestId || '');
  if (!/^[\w-]{8,64}$/.test(requestId)) throw new RequestError('Please refresh the page and try again', 400);

  let letter;
  try {
    letter = await letterModel.create({
      ...readDetails(type, req.body, visit),
      type,
      requestId,
      ref: `LTR-${localDateKey(new Date()).replace(/-/g, '')}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      appointmentId: String(visit._id),
      userId: visit.userId,
      memberId: visit.memberId || '',
      patientName: visit.userData?.name || 'Patient',
      docId: visit.docId,
      doctorName: visit.docData?.name || 'Doctor',
      degree: visit.docData?.degree || '',
      speciality: visit.docData?.speciality || '',
      visitDate: visit.slotDate,
    });
  } catch (error) {
    // A double click: answer with the letter the first click made.
    const first = error?.code === 11000 ? await letterModel.findOne({ requestId, docId: req.docId }) : null;
    if (!first) throw error;
    return res.json({ success: true, message: `${TITLES[first.type]} ready`, letter: letterView(first) });
  }
  notificationModel
    .create({
      userId: visit.userId,
      title: `${TITLES[type]} ready`,
      message: `${letter.doctorName} wrote a letter for ${letter.patientName}. Open Medical Records to print it.`,
      type: 'info',
    })
    .catch(() => {});
  return res.status(201).json({ success: true, message: `${TITLES[type]} ready`, letter: letterView(letter) });
});

export const withdrawLetter = route(async (req, res) => {
  const letter = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await letterModel.findOneAndUpdate(
        { _id: req.params.id, docId: req.docId, withdrawnAt: null },
        { withdrawnAt: new Date() },
        { returnDocument: 'after' }
      )
    : null;
  if (!letter) throw new RequestError('Letter not found, or already withdrawn', 404);
  res.json({ success: true, message: 'Withdrawn. Anyone who checks it will see that it is no longer valid', letter: letterView(letter) });
});

export const listMyLetters = route(async (req, res) => {
  const letters = await letterModel.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(100);
  res.json({ success: true, letters: letters.map(letterView) });
});

/** What an employer or another clinic sees. Never the text of the letter. */
export const verifyLetter = async (ref, code) => {
  const letter = await letterModel.findOne({ ref });
  if (!letter || !isValidVerificationCode(letter._id, letter.ref, code)) return null;
  return {
    kind: 'letter',
    bookingRef: letter.ref,
    title: TITLES[letter.type],
    status: letter.withdrawnAt ? 'withdrawn' : 'valid',
    patientInitials: maskPatientName(letter.patientName),
    doctorName: letter.doctorName,
    speciality: letter.speciality,
    issuedAt: letter.createdAt,
    fromDate: letter.fromDate,
    toDate: letter.toDate,
  };
};
