import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import medicalRecordModel, { RECORD_CATEGORIES } from '../models/medicalRecordModel.js';
import medicationModel from '../models/medicationModel.js';
import userModel from '../models/userModel.js';
import vitalModel from '../models/vitalModel.js';
import { recordsDirectory } from '../middlewares/medicalRecordUpload.js';
import familyMemberModel from '../models/familyMemberModel.js';
import labOrderModel from '../models/labOrderModel.js';
import { personFilter, requireMember } from './familyController.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { localDateKey } from '../utils/reminderScheduler.js';

const MAX_RECORDS = 60;

export const removeFile = (file) => {
  if (file) fs.unlink(path.join(recordsDirectory, path.basename(file)), () => {});
};

export const sendRecord = (res, record) => {
  if (!record) throw new RequestError('Record not found', 404);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', record.mimeType);
  res.setHeader('Content-Disposition', 'inline');
  res.sendFile(path.basename(record.file), { root: recordsDirectory }, (error) => {
    if (error && !res.headersSent) res.status(404).json({ success: false, message: 'File not found' });
  });
};

export const findRecord = (id, userId, scope = {}) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new RequestError('Invalid record', 400);
  return medicalRecordModel.findOne({ _id: id, userId: String(userId), ...scope }).select('+file');
};

// ---------- Patient ----------

export const listMyRecords = route(async (req, res) => {
  const records = await medicalRecordModel.find({ userId: req.userId }).sort({ recordDate: -1, createdAt: -1 }).limit(500);
  res.json({ success: true, records });
});

export const addMyRecord = route(async (req, res) => {
  const file = req.file?.filename;
  try {
    if (!file) throw new RequestError('Please choose a file', 400);
    const title = String(req.body?.title || '').trim().slice(0, 120);
    if (!title) throw new RequestError('Please give the record a name', 400);
    const recordDate = String(req.body?.recordDate || '');
    const parsed = recordDate ? new Date(`${recordDate}T00:00:00.000Z`) : null;
    if (recordDate) {
      const real = /^\d{4}-\d{2}-\d{2}$/.test(recordDate) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(recordDate);
      if (!real || recordDate > localDateKey(new Date())) throw new RequestError('Please choose a valid date, not in the future', 400);
    }
    if ((await medicalRecordModel.countDocuments({ userId: req.userId, fromClinic: { $ne: true } })) >= MAX_RECORDS) {
      throw new RequestError(`You can keep up to ${MAX_RECORDS} records. Delete one to add another`, 409);
    }
    const member = req.body?.memberId ? await requireMember(req.body.memberId, req.userId) : null;
    const created = await medicalRecordModel.create({
      userId: req.userId,
      memberId: member ? String(member._id) : '',
      title,
      category: RECORD_CATEGORIES.includes(req.body?.category) ? req.body.category : 'other',
      recordDate,
      file,
      mimeType: req.file.mimetype,
      size: req.file.size,
    });
    res.status(201).json({ success: true, message: 'Record saved', record: await medicalRecordModel.findById(created._id) });
  } catch (error) {
    removeFile(file);
    throw error;
  }
});

export const openMyRecord = route(async (req, res) => sendRecord(res, await findRecord(req.params.id, req.userId)));

export const deleteMyRecord = route(async (req, res) => {
  const record = await findRecord(req.params.id, req.userId);
  if (!record) throw new RequestError('Record not found', 404);
  if (record.fromClinic) throw new RequestError('This result came from the clinic, so it stays in your records', 403);
  await record.deleteOne();
  removeFile(record.file);
  res.json({ success: true, message: 'Record deleted' });
});

// ---------- Doctor ----------

/** A doctor may see a patient's file only through a visit that is theirs and wasn't cancelled. */
const doctorsVisit = async (req) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new RequestError('Invalid appointment', 400);
  const visit = await appointmentModel.findOne({ _id: req.params.id, docId: req.docId, cancelled: false });
  if (!visit) throw new RequestError('Visit not found', 404);
  return visit;
};

export const getPatientFile = route(async (req, res) => {
  const visit = await doctorsVisit(req);
  const { userId } = visit;
  // Each person on a shared account has their own file.
  const memberId = visit.memberId || '';
  const whose = personFilter(memberId);
  const [account, member, visits, vitals, medications, records, labOrders] = await Promise.all([
    // Walk-ins without an account have an ID that isn't an ObjectId.
    mongoose.Types.ObjectId.isValid(userId)
      ? userModel.findById(userId).select('name gender dob phone bloodGroup allergies chronicConditions emergencyContact').lean()
      : null,
    memberId ? familyMemberModel.findById(memberId).lean() : null,
    appointmentModel
      .find({ userId, ...whose, isCompleted: true, cancelled: false, _id: { $ne: visit._id } })
      .select('slotDate slotTime reason prescription vitals docData.name docData.speciality')
      .sort({ slotDate: -1, slotTime: -1 })
      .limit(30)
      .lean(),
    // Home readings and the pill tracker belong to the account holder.
    memberId ? [] : vitalModel.find({ userId }).sort({ recordedAt: -1 }).limit(10).lean(),
    memberId ? [] : medicationModel.find({ userId, active: true }).select('name dosage frequency').sort({ createdAt: -1 }).limit(30).lean(),
    medicalRecordModel.find({ userId, ...whose }).sort({ recordDate: -1, createdAt: -1 }).limit(100),
    labOrderModel.find({ userId, ...whose, open: true }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);
  const person = { ...visit.userData, ...(memberId ? member : account), phone: account?.phone || visit.userData?.phone };
  res.json({
    success: true,
    patient: {
      // The name on the booking: it may be for a family member.
      name: visit.userData?.name || 'Patient',
      accountName: account?.name || '',
      // A saved family member has their own details here, not the account holder's.
      isMember: Boolean(memberId),
      phone: person.phone || '',
      gender: person.gender && person.gender !== 'Not Selected' ? person.gender : '',
      dob: person.dob && person.dob !== 'Not Selected' ? person.dob : '',
      bloodGroup: person.bloodGroup || '',
      allergies: person.allergies || '',
      chronicConditions: person.chronicConditions || '',
      emergencyContact: person.emergencyContact || null,
    },
    visit: {
      _id: visit._id,
      reason: visit.reason,
      vitals: visit.vitals,
      currentMedications: visit.preVisitIntake?.currentMedications || '',
    },
    history: visits.map(({ docData, ...row }) => ({ ...row, doctorName: docData?.name || 'Doctor', speciality: docData?.speciality || '' })),
    vitals,
    medications,
    records,
    labOrders,
  });
});

export const openPatientRecord = route(async (req, res) => {
  const visit = await doctorsVisit(req);
  sendRecord(res, await findRecord(req.params.recordId, visit.userId, personFilter(visit.memberId)));
});
