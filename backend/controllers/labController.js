import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import labOrderModel from '../models/labOrderModel.js';
import medicalRecordModel from '../models/medicalRecordModel.js';
import notificationModel from '../models/notificationModel.js';
import serviceModel from '../models/serviceModel.js';
import { logAudit } from '../utils/auditLog.js';
import { escapeRegex, readPaging } from '../utils/appointmentSearch.js';
import { addCharge } from '../utils/chargeService.js';
import { escapeHtml, sendEmail } from '../utils/emailConfig.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { localDateKey } from '../utils/reminderScheduler.js';
import { findRecord, removeFile, sendRecord } from './recordsController.js';

const VIEWS = {
  todo: { status: { $in: ['ordered', 'collected'] } },
  ready: { status: 'ready' },
  review: { status: 'ready', reviewedAt: null },
  all: {},
};

const listOrders = async (query, scope, fallback) => {
  const view = Object.hasOwn(VIEWS, String(query.view)) ? query.view : fallback;
  const filter = { ...scope, ...VIEWS[view] };
  const text = String(query.q || '').trim().slice(0, 60);
  if (text) {
    const pattern = { $regex: escapeRegex(text), $options: 'i' };
    filter.$or = ['patientName', 'patientPhone', 'bookingRef', 'testName', 'doctorName'].map((field) => ({ [field]: pattern }));
  }
  const { page, limit, skip } = readPaging(query);
  const [orders, total] = await Promise.all([
    // Work still to do is oldest first, so nobody is forgotten.
    labOrderModel.find(filter).sort(view === 'todo' ? { createdAt: 1, _id: 1 } : { updatedAt: -1, _id: 1 }).skip(skip).limit(limit),
    labOrderModel.countDocuments(filter),
  ]);
  return { orders, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
};

const findOrder = async (id, scope = {}) => {
  const order = mongoose.Types.ObjectId.isValid(id) ? await labOrderModel.findOne({ _id: id, ...scope }) : null;
  if (!order) throw new RequestError('Lab test not found', 404);
  return order;
};

const cancelOrder = async (id, scope) => {
  const order = await findOrder(id, scope);
  const cancelled = await labOrderModel.findOneAndUpdate(
    { _id: order._id, status: 'ordered' },
    { status: 'cancelled', open: false },
    { returnDocument: 'after' }
  );
  if (!cancelled) throw new RequestError('This test can no longer be cancelled');
  return cancelled;
};

// ---------- Doctor ----------

export const orderLabTests = route(async (req, res) => {
  const visit = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await appointmentModel.findOne({ _id: req.params.id, docId: req.docId, cancelled: false })
    : null;
  if (!visit) throw new RequestError('Visit not found', 404);
  const ids = [...new Set(Array.isArray(req.body?.testIds) ? req.body.testIds.map(String) : [])];
  if (!ids.length || ids.length > 20 || !ids.every((id) => mongoose.Types.ObjectId.isValid(id))) {
    throw new RequestError('Please choose at least one test', 400);
  }
  const tests = await serviceModel.find({ _id: { $in: ids }, kind: 'lab', active: true });
  if (tests.length !== ids.length) throw new RequestError('One of these tests is no longer offered', 400);

  const orders = [];
  for (const test of tests) {
    try {
      orders.push(
        await labOrderModel.create({
          appointmentId: String(visit._id),
          bookingRef: visit.bookingRef,
          userId: visit.userId,
          memberId: visit.memberId || '',
          patientName: visit.userData?.name || 'Patient',
          patientPhone: visit.userData?.phone || '',
          docId: visit.docId,
          doctorName: visit.docData?.name || 'Doctor',
          serviceId: String(test._id),
          testName: test.name,
          price: test.price,
          note: String(req.body?.note || '').trim().slice(0, 300),
        })
      );
    } catch (error) {
      // Already ordered for this visit.
      if (error?.code !== 11000) throw error;
    }
  }
  if (!orders.length) throw new RequestError('Already ordered for this visit');
  notificationModel
    .create({
      userId: visit.userId,
      title: 'Lab tests ordered',
      message: `${visit.docData?.name || 'Your doctor'} ordered tests for ${visit.userData?.name || 'you'}: ${orders.map((order) => order.testName).join(', ')}. Please visit the clinic lab.`.slice(0, 500),
      type: 'info',
    })
    .catch(() => {});
  res.status(201).json({ success: true, message: `${orders.length} ${orders.length === 1 ? 'test' : 'tests'} ordered`, orders });
});

export const listDoctorLab = route(async (req, res) => {
  const [list, toReview] = await Promise.all([
    listOrders(req.query, { docId: req.docId }, 'review'),
    labOrderModel.countDocuments({ docId: req.docId, ...VIEWS.review }),
  ]);
  res.json({ success: true, ...list, toReview });
});

export const reviewLabResult = route(async (req, res) => {
  const order = await findOrder(req.params.id, { docId: req.docId });
  // Only the version the doctor saw: a result corrected since must be read again.
  const seen = new Date(req.body?.readyAt || 0);
  const reviewed = await labOrderModel.findOneAndUpdate(
    { _id: order._id, status: 'ready', readyAt: seen },
    { reviewedAt: new Date() },
    { returnDocument: 'after' }
  );
  if (!reviewed) throw new RequestError('This result is not ready, or was just corrected. Please refresh');
  res.json({ success: true, message: 'Marked as reviewed', order: reviewed });
});

export const cancelDoctorLab = route(async (req, res) => {
  res.json({ success: true, message: 'Test cancelled', order: await cancelOrder(req.params.id, { docId: req.docId }) });
});

/** The ordering doctor can open a result for as long as it exists. */
export const openDoctorLabFile = route(async (req, res) => {
  const order = await findOrder(req.params.id, { docId: req.docId, recordId: { $ne: '' } });
  sendRecord(res, await findRecord(order.recordId, order.userId));
});

// ---------- Lab ----------

export const listLab = route(async (req, res) => {
  res.json({ success: true, ...(await listOrders(req.query, {}, 'todo')) });
});

export const collectSample = route(async (req, res) => {
  await findOrder(req.params.id);
  const order = await labOrderModel.findOneAndUpdate(
    { _id: req.params.id, status: 'ordered' },
    { status: 'collected', collectedAt: new Date(), collectedByName: req.actor.name },
    { returnDocument: 'after' }
  );
  if (!order) throw new RequestError('This sample was already taken, or the test was cancelled');
  try {
    if (order.price > 0) {
      await addCharge({
        appointmentId: order.appointmentId,
        kind: 'lab',
        label: order.testName,
        amount: order.price,
        actor: req.actor,
        key: `lab-${order._id}`,
      });
    }
  } catch (error) {
    await labOrderModel.updateOne({ _id: order._id, status: 'collected' }, { status: 'ordered', collectedAt: null, collectedByName: '' });
    throw error;
  }
  await logAudit(req.actor, 'lab.collected', `Took a sample from ${order.patientName} for ${order.testName} (${order.bookingRef})`, order._id);
  res.json({ success: true, message: order.price > 0 ? 'Sample taken. The price is now on the bill' : 'Sample taken', order });
});

const announceResult = (order, correction) => {
  notificationModel
    .create({
      userId: order.userId,
      title: correction ? 'Lab result corrected' : 'Lab result ready',
      message: `The ${order.testName} result for ${order.patientName} is in Medical Records. ${order.doctorName} can see it too.`,
      type: 'info',
    })
    .catch(() => {});
  appointmentModel
    .findById(order.appointmentId)
    .select('userData.email')
    .then((visit) =>
      sendEmail({
        to: visit?.userData?.email,
        subject: 'Your lab result is ready',
        title: 'Lab result ready',
        // The result itself stays out of the email: inboxes are often shared.
        bodyHtml: `<p>The <strong>${escapeHtml(order.testName)}</strong> result for ${escapeHtml(order.patientName)} is ready. Sign in and open <strong>Medical Records</strong> to see it.</p>`,
      })
    )
    .catch(() => {});
};

export const saveResult = route(async (req, res) => {
  const file = req.file?.filename;
  let record;
  try {
    const order = await findOrder(req.params.id);
    if (!['collected', 'ready'].includes(order.status)) throw new RequestError('Take the sample first');
    const resultText = String(req.body?.resultText || '').trim().slice(0, 2000);
    if (!file && !resultText && !order.recordId) throw new RequestError('Please type the result or attach the report', 400);
    if (file) {
      record = await medicalRecordModel.create({
        userId: order.userId,
        memberId: order.memberId,
        title: order.testName,
        category: 'lab_report',
        recordDate: localDateKey(new Date()),
        fromClinic: true,
        file,
        mimeType: req.file.mimetype,
        size: req.file.size,
      });
    }
    const correction = order.status === 'ready';
    const saved = await labOrderModel.findOneAndUpdate(
      { _id: order._id, status: order.status, recordId: order.recordId },
      {
        status: 'ready',
        resultText,
        abnormal: String(req.body?.abnormal) === 'true',
        readyAt: new Date(),
        readyByName: req.actor.name,
        // A corrected result must be looked at again.
        reviewedAt: null,
        ...(record ? { recordId: String(record._id) } : {}),
      },
      { returnDocument: 'after' }
    );
    if (!saved) throw new RequestError('Someone else just changed this result. Please refresh');
    // From here the new file belongs to the saved result.
    const replaced = record && order.recordId;
    record = null;
    if (replaced) {
      const old = await medicalRecordModel.findByIdAndDelete(replaced).select('+file');
      removeFile(old?.file);
    }
    await logAudit(
      req.actor,
      correction ? 'lab.corrected' : 'lab.result',
      `${correction ? 'Corrected' : 'Saved'} the ${saved.testName} result for ${saved.patientName} (${saved.bookingRef})`,
      saved._id
    );
    announceResult(saved, correction);
    res.json({ success: true, message: 'Result saved. The patient and doctor can see it', order: saved });
  } catch (error) {
    if (record) await medicalRecordModel.deleteOne({ _id: record._id });
    const inUse = file && (await medicalRecordModel.exists({ file }));
    if (!inUse) removeFile(file);
    throw error;
  }
});

export const cancelLab = route(async (req, res) => {
  const order = await cancelOrder(req.params.id);
  await logAudit(req.actor, 'lab.cancelled', `Cancelled ${order.testName} for ${order.patientName} (${order.bookingRef})`, order._id);
  res.json({ success: true, message: 'Test cancelled', order });
});

export const openLabFile = route(async (req, res) => {
  const order = await findOrder(req.params.id, { recordId: { $ne: '' } });
  sendRecord(res, await findRecord(order.recordId, order.userId));
});

// ---------- Patient ----------

export const listMyLab = route(async (req, res) => {
  const orders = await labOrderModel
    .find({ userId: req.userId, status: { $ne: 'cancelled' } })
    .select('-docId -serviceId -collectedByName -readyByName -reviewedAt')
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ success: true, orders });
});
