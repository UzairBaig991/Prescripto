import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import medicalRecordModel, { RECORD_CATEGORIES } from '../models/medicalRecordModel.js';
import medicationModel from '../models/medicationModel.js';
import userModel from '../models/userModel.js';
import vitalModel from '../models/vitalModel.js';
import { recordsDirectory } from '../middlewares/medicalRecordUpload.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { localDateKey } from '../utils/reminderScheduler.js';

const MAX_RECORDS = 60;

const removeFile = (file) => {
  if (file) fs.unlink(path.join(recordsDirectory, path.basename(file)), () => {});
};

const sendRecord = (res, record) => {
  if (!record) throw new RequestError('Record not found', 404);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', record.mimeType);
  res.setHeader('Content-Disposition', 'inline');
  res.sendFile(path.basename(record.file), { root: recordsDirectory }, (error) => {
    if (error && !res.headersSent) res.status(404).json({ success: false, message: 'File not found' });
  });
};

const findRecord = (id, userId) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new RequestError('Invalid record', 400);
  return medicalRecordModel.findOne({ _id: id, userId: String(userId) }).select('+file');
};

// ---------- Patient ----------

export const listMyRecords = route(async (req, res) => {
  const records = await medicalRecordModel.find({ userId: req.userId }).sort({ recordDate: -1, createdAt: -1 }).limit(MAX_RECORDS);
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
    if ((await medicalRecordModel.countDocuments({ userId: req.userId })) >= MAX_RECORDS) {
      throw new RequestError(`You can keep up to ${MAX_RECORDS} records. Delete one to add another`, 409);
    }
    const created = await medicalRecordModel.create({
      userId: req.userId,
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
  const [account, visits, vitals, medications, records] = await Promise.all([
    // Walk-ins without an account have an ID that isn't an ObjectId.
    mongoose.Types.ObjectId.isValid(userId)
      ? userModel.findById(userId).select('name gender dob phone bloodGroup allergies chronicConditions emergencyContact').lean()
      : null,
    appointmentModel
      .find({ userId, isCompleted: true, cancelled: false, _id: { $ne: visit._id } })
      .select('slotDate slotTime reason prescription docData.name docData.speciality')
      .sort({ slotDate: -1, slotTime: -1 })
      .limit(30)
      .lean(),
    vitalModel.find({ userId }).sort({ recordedAt: -1 }).limit(10).lean(),
    medicationModel.find({ userId, active: true }).select('name dosage frequency').sort({ createdAt: -1 }).limit(30).lean(),
    medicalRecordModel.find({ userId }).sort({ recordDate: -1, createdAt: -1 }).limit(MAX_RECORDS),
  ]);
  const person = { ...visit.userData, ...account };
  res.json({
    success: true,
    patient: {
      // The name on the booking: it may be for a family member.
      name: visit.userData?.name || 'Patient',
      accountName: account?.name || '',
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
      currentMedications: visit.preVisitIntake?.currentMedications || '',
    },
    history: visits.map(({ docData, ...row }) => ({ ...row, doctorName: docData?.name || 'Doctor', speciality: docData?.speciality || '' })),
    vitals,
    medications,
    records,
  });
});

export const openPatientRecord = route(async (req, res) => {
  const visit = await doctorsVisit(req);
  sendRecord(res, await findRecord(req.params.recordId, visit.userId));
});
