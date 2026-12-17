import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import dispenseModel from '../models/dispenseModel.js';
import medicineModel from '../models/medicineModel.js';
import { findAllergyClashes } from '../utils/allergy.js';
import { escapeRegex, readPaging } from '../utils/appointmentSearch.js';
import { logAudit } from '../utils/auditLog.js';
import { formatRs, parseAmount, round2 } from '../utils/billing.js';
import { addCharge, chargeIdFor, removeCharge } from '../utils/chargeService.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { currentAllergies } from '../utils/personDetails.js';
import { localDateKey } from '../utils/reminderScheduler.js';
import { EXPIRY_WARNING_DAYS, planTake, stockAlerts } from '../utils/stock.js';

const MAX_UNITS = 100000;
const TODO_DAYS = 7;
const daysFrom = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
};
const text = (value, max) => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const wholeNumber = (value, label, min = 0) => {
  const raw = String(value ?? '').trim();
  if (!/^\d{1,6}$/.test(raw) || Number(raw) < min || Number(raw) > MAX_UNITS) {
    throw new RequestError(`Please enter a whole number for the ${label}${min ? `, at least ${min}` : ''}`, 400);
  }
  return Number(raw);
};
const isRealDate = (value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

const findMedicine = async (id) => {
  const medicine = mongoose.Types.ObjectId.isValid(String(id)) ? await medicineModel.findById(String(id)) : null;
  if (!medicine) throw new RequestError('Medicine not found', 404);
  return medicine;
};
const medicineView = (medicine) => {
  const { _id, name, unit, price, reorderLevel, active, batches } = medicine;
  return {
    _id, name, unit, price, reorderLevel, active,
    batches: batches.filter((batch) => batch.quantity > 0).sort((a, b) => a.expiry.localeCompare(b.expiry)),
    ...stockAlerts(medicine, localDateKey(new Date()), localDateKey(daysFrom(EXPIRY_WARNING_DAYS))),
  };
};

// ---------- Stock ----------

/** Change a medicine's batches only if nobody else has since they were read. */
const changeStock = async (id, change) => {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const medicine = await findMedicine(id);
    const result = change(medicine);
    const saved = await medicineModel.findOneAndUpdate(
      { _id: medicine._id, rev: medicine.rev },
      { $set: { batches: medicine.batches }, $inc: { rev: 1 } },
      { returnDocument: 'after' }
    );
    if (saved) return { medicine: saved, result };
  }
  throw new RequestError('This medicine is being updated by someone else. Please try again');
};

const takeStock = async (item) => {
  const { result } = await changeStock(item.medicineId, (medicine) => {
    const plan = planTake(medicine.batches, item.quantity, localDateKey(new Date()));
    if (!plan) throw new RequestError(`Not enough ${medicine.name} in stock`);
    for (const { batchId, quantity } of plan) medicine.batches.id(batchId).quantity -= quantity;
    return plan;
  });
  return result;
};

const putBack = (item) =>
  changeStock(item.medicineId, (medicine) => {
    for (const { batchId, quantity } of item.taken) {
      const batch = medicine.batches.id(batchId);
      if (batch) batch.quantity += quantity;
    }
  });

export const listMedicines = route(async (req, res) => {
  const medicines = await medicineModel.find(req.query.active ? { active: true } : {}).sort({ name: 1 }).limit(2000);
  res.json({ success: true, medicines: medicines.map(medicineView) });
});

const readMedicine = (body) => {
  const name = text(body?.name, 100);
  if (name.length < 2) throw new RequestError('Please enter the medicine name', 400);
  const price = parseAmount(body?.price, { allowZero: true });
  if (price === null) throw new RequestError('Please enter a valid price', 400);
  return { name, price, unit: text(body?.unit, 20) || 'tablet', reorderLevel: wholeNumber(body?.reorderLevel ?? 10, 'low-stock level') };
};
const explainDuplicate = (error) => {
  throw error?.code === 11000 ? new RequestError('This medicine is already on the list') : error;
};

export const createMedicine = route(async (req, res) => {
  const medicine = await medicineModel.create(readMedicine(req.body)).catch(explainDuplicate);
  await logAudit(req.actor, 'pharmacy.medicine_added', `Added ${medicine.name} at ${formatRs(medicine.price)} a ${medicine.unit}`, medicine._id);
  res.status(201).json({ success: true, message: `${medicine.name} added`, medicine: medicineView(medicine) });
});

export const updateMedicine = route(async (req, res) => {
  const current = await findMedicine(req.params.id);
  const changes = readMedicine({ ...current.toObject(), ...req.body });
  if (typeof req.body?.active === 'boolean') changes.active = req.body.active;
  const medicine = await medicineModel.findByIdAndUpdate(current._id, changes, { returnDocument: 'after' }).catch(explainDuplicate);
  await logAudit(req.actor, 'pharmacy.medicine_changed', `${medicine.name}: ${formatRs(medicine.price)} a ${medicine.unit}${medicine.active ? '' : ', hidden'}`, medicine._id);
  res.json({ success: true, message: `${medicine.name} saved`, medicine: medicineView(medicine) });
});

export const receiveStock = route(async (req, res) => {
  const quantity = wholeNumber(req.body?.quantity, 'quantity', 1);
  const batchNo = text(req.body?.batchNo, 40).toUpperCase();
  const expiry = String(req.body?.expiry || '');
  if (!isRealDate(expiry) || expiry <= localDateKey(new Date())) throw new RequestError('Please enter an expiry date in the future', 400);
  const { medicine } = await changeStock(req.params.id, (row) => {
    const same = row.batches.find((batch) => batch.batchNo === batchNo && batch.expiry === expiry);
    if (same) same.quantity += quantity;
    else row.batches.push({ batchNo, expiry, quantity });
  });
  await logAudit(req.actor, 'pharmacy.stock_received', `Received ${quantity} ${medicine.name}${batchNo && `, batch ${batchNo}`}, expires ${expiry}`, medicine._id);
  res.status(201).json({ success: true, message: `${quantity} added to ${medicine.name}`, medicine: medicineView(medicine) });
});

export const correctStock = route(async (req, res) => {
  const quantity = wholeNumber(req.body?.quantity, 'quantity');
  const reason = text(req.body?.reason, 200);
  if (reason.length < 3) throw new RequestError('Please give a reason for this correction', 400);
  const { medicine, result } = await changeStock(req.params.id, (row) => {
    const batch = row.batches.id(String(req.params.batchId));
    if (!batch) throw new RequestError('Batch not found', 404);
    // The count they saw. A sale made meanwhile must not be overwritten.
    if (Number(req.body?.seen) !== batch.quantity) throw new RequestError('This stock just changed. Please check the count and try again');
    const before = batch.quantity;
    batch.quantity = quantity;
    return before;
  });
  await logAudit(req.actor, 'pharmacy.stock_corrected', `${medicine.name}: ${result} to ${quantity}. ${reason}`, medicine._id);
  res.json({ success: true, message: `${medicine.name} corrected`, medicine: medicineView(medicine) });
});

// ---------- Prescriptions ----------

const RX_FIELDS =
  'bookingRef userId memberId userData.name userData.phone userData.allergies docData.name slotDate cancelled prescription.medicines prescription.issuedAt prescription.allergyConfirmed pharmacyStatus';

export const listPrescriptions = route(async (req, res) => {
  const done = req.query.view === 'done';
  const filter = {
    cancelled: false,
    'prescription.medicines.0': { $exists: true },
    ...(done
      ? { pharmacyStatus: { $in: ['done', 'skipped'] } }
      : { pharmacyStatus: { $in: ['', null] }, 'prescription.issuedAt': { $gte: daysFrom(-TODO_DAYS) } }),
  };
  const query = text(req.query.q, 60);
  if (query) {
    const pattern = { $regex: escapeRegex(query), $options: 'i' };
    filter.$or = ['userData.name', 'userData.phone', 'bookingRef'].map((field) => ({ [field]: pattern }));
  }
  const { page, limit, skip } = readPaging(req.query);
  const [visits, total] = await Promise.all([
    appointmentModel.find(filter).select(RX_FIELDS).sort({ 'prescription.issuedAt': done ? -1 : 1, _id: 1 }).skip(skip).limit(limit).lean(),
    appointmentModel.countDocuments(filter),
  ]);
  const given = await dispenseModel
    .find({ appointmentId: { $in: visits.map((visit) => String(visit._id)) }, status: 'done' })
    .select('-items.taken -requestId')
    .lean();
  const prescriptions = await Promise.all(
    // The diagnosis and the doctor's notes are left out: the pharmacy doesn't need them.
    visits.map(async (visit) => ({
      _id: visit._id,
      bookingRef: visit.bookingRef,
      patientName: visit.userData?.name || 'Patient',
      patientPhone: visit.userData?.phone || '',
      doctorName: visit.docData?.name || 'Doctor',
      medicines: visit.prescription.medicines,
      issuedAt: visit.prescription.issuedAt,
      allergyConfirmed: Boolean(visit.prescription.allergyConfirmed),
      allergies: await currentAllergies(visit),
      pharmacyStatus: visit.pharmacyStatus || '',
      given: given.filter((row) => row.appointmentId === String(visit._id)),
    }))
  );
  res.json({ success: true, prescriptions, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

const findPrescription = async (id) => {
  const visit = mongoose.Types.ObjectId.isValid(id)
    ? await appointmentModel.findOne({ _id: id, cancelled: false, 'prescription.medicines.0': { $exists: true } })
    : null;
  if (!visit) throw new RequestError('Prescription not found', 404);
  return visit;
};

const readItems = async (wanted) => {
  if (!Array.isArray(wanted) || !wanted.length || wanted.length > 30) throw new RequestError('Please choose at least one medicine', 400);
  if (new Set(wanted.map((item) => String(item?.medicineId))).size !== wanted.length) throw new RequestError('A medicine is listed twice', 400);
  const items = [];
  for (const row of wanted) {
    const medicine = await findMedicine(row?.medicineId);
    if (!medicine.active) throw new RequestError(`${medicine.name} is no longer sold`, 400);
    const quantity = wholeNumber(row.quantity, `quantity of ${medicine.name}`, 1);
    items.push({
      medicineId: String(medicine._id),
      name: medicine.name,
      unit: medicine.unit,
      quantity,
      price: medicine.price,
      amount: round2(medicine.price * quantity),
      taken: [],
    });
  }
  return items;
};

export const dispense = route(async (req, res) => {
  const visit = await findPrescription(req.params.id);
  const requestId = String(req.body?.requestId || '');
  if (!/^[\w-]{8,64}$/.test(requestId)) throw new RequestError('Please refresh the page and try again', 400);
  const items = await readItems(req.body?.items);
  const clashes = findAllergyClashes(await currentAllergies(visit), items.map((item) => item.name));
  if (clashes.length && req.body?.allergyConfirmed !== true) {
    return res.status(409).json({ success: false, message: 'This may clash with an allergy on file', clashes });
  }

  const total = round2(items.reduce((sum, item) => sum + item.amount, 0));
  let record;
  try {
    record = await dispenseModel.create({
      requestId,
      appointmentId: String(visit._id),
      bookingRef: visit.bookingRef,
      userId: visit.userId,
      memberId: visit.memberId || '',
      patientName: visit.userData?.name || 'Patient',
      items,
      total,
      byName: req.actor.name,
    });
  } catch (error) {
    if (error?.code === 11000) throw new RequestError('This was already sent. Please refresh to see the result');
    throw error;
  }

  const key = `pharmacy-${record._id}`;
  const taken = [];
  try {
    for (const item of record.items) {
      item.taken = await takeStock(item);
      taken.push(item);
    }
    await record.save();
    if (total > 0) {
      await addCharge({
        appointmentId: record.appointmentId,
        kind: 'pharmacy',
        label: `Medicines: ${items.map((item) => `${item.name} x${item.quantity}`).join(', ')}`.slice(0, 200),
        amount: total,
        actor: req.actor,
        key,
      });
      record.chargeId = String(chargeIdFor(visit._id, key));
    }
  } catch (error) {
    for (const item of taken) await putBack(item);
    await dispenseModel.updateOne({ _id: record._id }, { status: 'failed' });
    throw error;
  }
  record.status = 'done';
  await record.save();
  await appointmentModel.updateOne({ _id: visit._id }, { pharmacyStatus: 'done' });
  await logAudit(
    req.actor,
    'pharmacy.dispensed',
    `Gave ${record.patientName} ${items.map((item) => `${item.quantity} ${item.name}`).join(', ')} (${visit.bookingRef})${clashes.length ? '. Allergy warning confirmed' : ''}`,
    record._id
  );
  return res.status(201).json({ success: true, message: total > 0 ? `Done. ${formatRs(total)} is now on the bill` : 'Done', total });
});

export const undoDispense = route(async (req, res) => {
  // Claimed first, so two clicks can't return the stock twice.
  const record = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await dispenseModel.findOneAndUpdate({ _id: req.params.id, status: 'done' }, { status: 'undoing' }, { returnDocument: 'after' })
    : null;
  if (!record) throw new RequestError('This was already undone or does not exist', 404);
  try {
    if (record.chargeId) await removeCharge({ appointmentId: record.appointmentId, chargeId: record.chargeId, kinds: ['pharmacy'] });
  } catch (error) {
    await dispenseModel.updateOne({ _id: record._id }, { status: 'done' });
    throw error;
  }
  for (const item of record.items) await putBack(item);
  await dispenseModel.updateOne({ _id: record._id }, { status: 'undone' });
  if (!(await dispenseModel.exists({ appointmentId: record.appointmentId, status: 'done' }))) {
    await appointmentModel.updateOne({ _id: record.appointmentId }, { pharmacyStatus: '' });
  }
  await logAudit(
    req.actor,
    'pharmacy.undone',
    `Took back ${record.items.map((item) => `${item.quantity} ${item.name}`).join(', ')} from ${record.patientName} (${record.bookingRef})`,
    record._id
  );
  res.json({ success: true, message: 'Undone. The stock is back and the bill is corrected' });
});

/** The patient buys elsewhere. This only takes the prescription off the list. */
export const skipPrescription = route(async (req, res) => {
  const visit = await findPrescription(req.params.id);
  const changed = await appointmentModel.updateOne({ _id: visit._id, pharmacyStatus: { $in: ['', null] } }, { pharmacyStatus: 'skipped' });
  if (!changed.modifiedCount) throw new RequestError('This prescription was already handled');
  await logAudit(req.actor, 'pharmacy.skipped', `${visit.userData?.name} did not buy here (${visit.bookingRef})`, visit._id);
  res.json({ success: true, message: 'Taken off the list' });
});
