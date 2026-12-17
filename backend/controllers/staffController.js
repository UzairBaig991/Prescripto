import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import validator from 'validator';
import staffModel from '../models/staffModel.js';
import { sendServerError } from '../utils/httpErrors.js';
import { signRoleToken } from '../utils/tokens.js';
import { validateNewPassword } from '../utils/passwordReset.js';
import { logAudit } from '../utils/auditLog.js';

const ROLES = ['cashier', 'receptionist', 'nurse', 'pharmacist', 'lab', 'manager'];
const bad = (res, message, status = 400) => res.status(status).json({ success: false, message });

/** Sign in a staff member. Returns null when the details don't match. */
export const signInStaff = async (email, password) => {
  const staff = await staffModel.findOne({ email: String(email || '').trim().toLowerCase() }).select('+password');
  if (!staff || !(await bcrypt.compare(String(password || ''), staff.password)) || !staff.active) return null;
  return {
    id: String(staff._id),
    token: signRoleToken({ id: String(staff._id), tv: staff.tokenVersion || 0 }, 'staff'),
    role: staff.role,
    name: staff.name,
  };
};

export const staffSignedIn = (id) => staffModel.updateOne({ _id: id }, { lastLoginAt: new Date() });

export const listStaff = async (req, res) => {
  try {
    res.json({ success: true, staff: await staffModel.find().select('-tokenVersion').sort({ createdAt: -1 }) });
  } catch (error) {
    sendServerError(res, error);
  }
};

export const createStaff = async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = String(req.body?.role || '');
    if (!name) return bad(res, 'Please enter a name');
    if (!validator.isEmail(email)) return bad(res, 'Please enter a valid email');
    if (!ROLES.includes(role)) return bad(res, 'Please choose a role');
    const problem = validateNewPassword(req.body?.password, { email, name });
    if (problem) return bad(res, problem);
    if (email === String(process.env.ADMIN_EMAIL || '').trim().toLowerCase()) {
      return bad(res, 'This email belongs to the administrator', 409);
    }

    const password = await bcrypt.hash(String(req.body.password), 10);
    const staff = await staffModel.create({ name, email, role, password });
    await logAudit(req.actor, 'staff.created', `Added ${name} (${email}) as ${role}`, staff._id);
    const saved = await staffModel.findById(staff._id).select('-tokenVersion');
    return res.status(201).json({ success: true, message: `${name} can now sign in to the Admin Portal`, staff: saved });
  } catch (error) {
    if (error?.code === 11000) return bad(res, 'Email already registered', 409);
    return sendServerError(res, error);
  }
};

export const updateStaff = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return bad(res, 'Invalid staff ID');
    const staff = await staffModel.findById(req.params.id);
    if (!staff) return bad(res, 'Staff member not found', 404);

    const changes = [];
    const { role, active, password } = req.body || {};
    if (role !== undefined && role !== staff.role) {
      if (!ROLES.includes(role)) return bad(res, 'Please choose a role');
      staff.role = role;
      changes.push(`role is now ${role}`);
    }
    if (typeof active === 'boolean' && active !== staff.active) {
      staff.active = active;
      changes.push(active ? 'reactivated' : 'deactivated');
    }
    if (password) {
      const problem = validateNewPassword(password, { email: staff.email, name: staff.name });
      if (problem) return bad(res, problem);
      staff.password = await bcrypt.hash(String(password), 10);
      changes.push('password reset');
    }
    if (changes.length === 0) return bad(res, 'Nothing to change');

    // A new password or a deactivation ends every session that person has.
    if (password || active === false) staff.tokenVersion += 1;
    await staff.save();
    await logAudit(req.actor, 'staff.updated', `${staff.name}: ${changes.join(', ')}`, staff._id);
    const saved = await staffModel.findById(staff._id).select('-tokenVersion');
    return res.json({ success: true, message: `${staff.name}: ${changes.join(', ')}`, staff: saved });
  } catch (error) {
    return sendServerError(res, error);
  }
};
