import mongoose from 'mongoose';
import serviceModel from '../models/serviceModel.js';
import { logAudit } from '../utils/auditLog.js';
import { formatRs, parseAmount } from '../utils/billing.js';
import { RequestError, route } from '../utils/httpErrors.js';

const readName = (value) => {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) throw new RequestError('Please enter a name of 2 to 80 letters', 400);
  return name;
};
const readPrice = (value) => {
  const price = parseAmount(value, { allowZero: true });
  if (price === null) throw new RequestError('Please enter a valid price', 400);
  return price;
};
const explainDuplicate = (error) => {
  throw error?.code === 11000 ? new RequestError('This name is already on the price list') : error;
};

export const listServices = route(async (req, res) => {
  const filter = { ...(req.query.active ? { active: true } : {}), ...(['lab', 'service'].includes(req.query.kind) ? { kind: req.query.kind } : {}) };
  res.json({ success: true, services: await serviceModel.find(filter).sort({ kind: -1, name: 1 }) });
});

export const listLabTests = route(async (req, res) => {
  res.json({ success: true, tests: await serviceModel.find({ kind: 'lab', active: true }).select('name price').sort({ name: 1 }) });
});

export const createService = route(async (req, res) => {
  const kind = String(req.body?.kind || '');
  if (!['lab', 'service'].includes(kind)) throw new RequestError('Please choose service or lab test', 400);
  const service = await serviceModel.create({ kind, name: readName(req.body.name), price: readPrice(req.body.price) }).catch(explainDuplicate);
  await logAudit(req.actor, 'settings.price_added', `Added ${service.name} at ${formatRs(service.price)}`, service._id);
  res.status(201).json({ success: true, message: `${service.name} added`, service });
});

export const updateService = route(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new RequestError('Invalid ID', 400);
  const service = await serviceModel.findById(req.params.id);
  if (!service) throw new RequestError('Not found', 404);
  if (req.body?.name !== undefined) service.name = readName(req.body.name);
  if (req.body?.price !== undefined) service.price = readPrice(req.body.price);
  if (typeof req.body?.active === 'boolean') service.active = req.body.active;
  await service.save().catch(explainDuplicate);
  await logAudit(req.actor, 'settings.price_changed', `${service.name}: ${formatRs(service.price)}${service.active ? '' : ', hidden'}`, service._id);
  res.json({ success: true, message: `${service.name} saved`, service });
});
