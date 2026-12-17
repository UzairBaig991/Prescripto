import mongoose from 'mongoose';
import staffModel from '../models/staffModel.js';
import { isAdminToken, verifyRoleToken } from '../utils/tokens.js';

/**
 * What each role may do at the clinic desk.
 * - reception: book visits, check patients in and run the waiting line
 * - desk: take payments and run their own cash drawer
 * - finance: approve transfers, refund, discount, void and see clinic-wide reports
 * - care: record readings such as blood pressure at check-in
 * - pharmacy: medicine stock and handing out prescriptions
 * - lab: take samples and enter test results
 * - owner: payment accounts, staff accounts and the activity log
 */
export const ROLE_PERMISSIONS = {
  admin: ['reception', 'desk', 'finance', 'care', 'lab', 'pharmacy', 'owner'],
  manager: ['reception', 'desk', 'finance'],
  receptionist: ['reception', 'desk'],
  cashier: ['desk'],
  nurse: ['reception', 'care'],
  pharmacist: ['pharmacy'],
  lab: ['lab'],
};

export const can = (actor, permission) =>
  Object.hasOwn(ROLE_PERMISSIONS, String(actor?.role)) && ROLE_PERMISSIONS[actor.role].includes(permission);

const findStaff = (id) => staffModel.findById(id).select('name role active tokenVersion').lean();

/** Work out who is signed in from the portal token, or null. */
export const resolveActor = async (token, { loadStaff = findStaff } = {}) => {
  if (isAdminToken(token)) return { id: 'admin', name: 'Administrator', role: 'admin' };
  const decoded = verifyRoleToken(token, 'staff');
  if (!decoded || !mongoose.Types.ObjectId.isValid(String(decoded.id))) return null;
  // Checked on every request, so deactivating someone takes effect at once.
  const staff = await loadStaff(String(decoded.id));
  if (!staff?.active || Number(staff.tokenVersion || 0) !== Number(decoded.tv || 0)) return null;
  return { id: String(decoded.id), name: staff.name, role: staff.role };
};

/** Allow signed-in staff (or the admin) with the given permission, or any of them when none is named. */
const authStaff = (permission) => async (req, res, next) => {
  try {
    const actor = req.headers.atoken ? await resolveActor(req.headers.atoken) : null;
    if (!actor) {
      return res.status(401).json({ success: false, message: 'Your session has ended. Please sign in again.' });
    }
    if (permission && !can(actor, permission)) {
      return res.status(403).json({ success: false, message: 'Your account does not have access to this' });
    }
    req.actor = actor;
    return next();
  } catch (error) {
    console.error('Staff authentication failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to check your session. Please try again.' });
  }
};

export default authStaff;
