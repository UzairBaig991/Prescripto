import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import doctorModel from '../models/doctorModel.js';
import staffModel from '../models/staffModel.js';
import twoFactorModel from '../models/twoFactorModel.js';
import { logAudit } from '../utils/auditLog.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { safeEqual } from '../utils/tokens.js';
import { finishSetup, redeemCode, removeTwoFactor, startSetup } from '../utils/twoFactor.js';

/** Who is signed in, whichever portal they use. */
const accountOf = async (req) => {
  if (req.docId) {
    const doctor = await doctorModel.findById(req.docId).select('name email password');
    if (!doctor) throw new RequestError('Account not found', 404);
    return { key: `doctor:${req.docId}`, label: doctor.email, actor: { id: req.docId, name: doctor.name, role: 'doctor' }, hash: doctor.password };
  }
  if (req.actor.role === 'admin') return { key: 'admin', label: process.env.ADMIN_EMAIL, actor: req.actor };
  const staff = await staffModel.findById(req.actor.id).select('email +password');
  if (!staff) throw new RequestError('Account not found', 404);
  return { key: `staff:${req.actor.id}`, label: staff.email, actor: req.actor, hash: staff.password };
};

// 400 rather than 401: the session is fine, only the typed password is wrong.
const requirePassword = async (account, password) => {
  const given = String(password ?? '');
  const right = account.key === 'admin' ? safeEqual(given, process.env.ADMIN_PASSWORD) : await bcrypt.compare(given, account.hash);
  if (!right) throw new RequestError('That password is not right', 400);
};

export const getTwoFactor = route(async (req, res) => {
  const row = await twoFactorModel.findOne({ account: (await accountOf(req)).key, enabled: true });
  res.json({ success: true, enabled: Boolean(row), recoveryLeft: row?.recoveryHashes.length || 0 });
});

export const setupTwoFactor = route(async (req, res) => {
  const account = await accountOf(req);
  await requirePassword(account, req.body?.password);
  res.json({ success: true, ...(await startSetup(account.key, account.label)) });
});

export const enableTwoFactor = route(async (req, res) => {
  const account = await accountOf(req);
  const recoveryCodes = await finishSetup(account.key, req.body?.code);
  await logAudit(account.actor, 'security.two_step_on', 'Turned on two-step sign-in');
  res.json({ success: true, message: 'Two-step sign-in is on', recoveryCodes });
});

export const disableTwoFactor = route(async (req, res) => {
  const account = await accountOf(req);
  await requirePassword(account, req.body?.password);
  await redeemCode(account.key, req.body?.code);
  await removeTwoFactor(account.key);
  await logAudit(account.actor, 'security.two_step_off', 'Turned off two-step sign-in');
  res.json({ success: true, message: 'Two-step sign-in is off' });
});

/** The admin helps a doctor or staff member who lost their phone. */
export const resetTwoFactor = route(async (req, res) => {
  const { type, id } = req.params;
  const model = { doctor: doctorModel, staff: staffModel }[type];
  if (!model || !mongoose.Types.ObjectId.isValid(id)) throw new RequestError('Invalid account', 400);
  const person = await model.findById(id).select('name');
  if (!person) throw new RequestError('Account not found', 404);
  const { deletedCount } = await removeTwoFactor(`${type}:${id}`);
  if (!deletedCount) throw new RequestError(`${person.name} does not use two-step sign-in`);
  await logAudit(req.actor, 'security.two_step_reset', `Reset two-step sign-in for ${person.name}`, id);
  res.json({ success: true, message: `${person.name} can now sign in with only their password` });
});
