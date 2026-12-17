import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import rxTemplateModel from '../models/rxTemplateModel.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { localDateKey } from '../utils/reminderScheduler.js';
import { readVitals } from '../utils/vitals.js';

const MAX_TEMPLATES = 100;

export const listTemplates = route(async (req, res) => {
  res.json({ success: true, templates: await rxTemplateModel.find({ docId: req.docId }).select('-docId').sort({ name: 1 }) });
});

/** Saving under a name that exists replaces that template. */
export const saveTemplate = route(async (req, res) => {
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 60) throw new RequestError('Please enter a name of 2 to 60 letters', 400);
  const details = {
    medicines: (Array.isArray(req.body?.medicines) ? req.body.medicines : []).map((line) => String(line).trim().slice(0, 300)).filter(Boolean).slice(0, 60),
    diagnosis: String(req.body?.diagnosis || '').trim().slice(0, 2000),
    notes: String(req.body?.notes || '').trim().slice(0, 2000),
  };
  if (!details.medicines.length && !details.diagnosis && !details.notes) throw new RequestError('Write the prescription first, then save it', 400);
  const collation = { locale: 'en', strength: 2 };
  const exists = await rxTemplateModel.findOne({ docId: req.docId, name }).collation(collation);
  if (!exists && (await rxTemplateModel.countDocuments({ docId: req.docId })) >= MAX_TEMPLATES) {
    throw new RequestError(`You can keep up to ${MAX_TEMPLATES} templates. Delete one first`);
  }
  const template = await rxTemplateModel
    .findOneAndUpdate({ docId: req.docId, name }, { $set: details }, { upsert: true, returnDocument: 'after', collation })
    .select('-docId');
  res.json({ success: true, message: exists ? `"${template.name}" updated` : `Saved as "${template.name}"`, template });
});

export const deleteTemplate = route(async (req, res) => {
  const { deletedCount } = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await rxTemplateModel.deleteOne({ _id: req.params.id, docId: req.docId })
    : { deletedCount: 0 };
  if (!deletedCount) throw new RequestError('Template not found', 404);
  res.json({ success: true, message: 'Template deleted' });
});

/** Readings taken by a nurse at check-in, or by the doctor. Only on the day, before the visit ends. */
export const recordVitals = async (id, body, name, scope = {}) => {
  const vitals = { ...readVitals(body), takenByName: name, takenAt: new Date() };
  const visit = mongoose.Types.ObjectId.isValid(id)
    ? await appointmentModel.findOneAndUpdate(
        { _id: id, ...scope, cancelled: false, isCompleted: false, slotDate: localDateKey(new Date()) },
        { vitals },
        { returnDocument: 'after' }
      )
    : null;
  if (!visit) throw new RequestError('Readings can only be saved for a visit today that has not finished');
  return visit;
};

export const saveDoctorVitals = route(async (req, res) => {
  const appointment = await recordVitals(req.params.id, req.body, 'Doctor', { docId: req.docId });
  res.json({ success: true, message: 'Readings saved', appointment });
});
