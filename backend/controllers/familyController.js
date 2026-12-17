import mongoose from 'mongoose';
import appointmentModel from '../models/appointmentModel.js';
import familyMemberModel, { RELATIONS } from '../models/familyMemberModel.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { localDateKey } from '../utils/reminderScheduler.js';

const MAX_MEMBERS = 10;
const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const readMember = (body) => {
  const text = (field, max) => String(body?.[field] ?? '').trim().slice(0, max);
  const name = text('name', 100).replace(/\s+/g, ' ');
  if (name.length < 2) throw new RequestError('Please enter their name', 400);
  const dob = text('dob', 10);
  if (dob) {
    const date = new Date(`${dob}T00:00:00.000Z`);
    const real = /^\d{4}-\d{2}-\d{2}$/.test(dob) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(dob);
    if (!real || dob > localDateKey(new Date()) || dob < '1900-01-01') throw new RequestError('Please enter a valid date of birth', 400);
  }
  const oneOf = (field, list, fallback) => (list.includes(body?.[field]) ? body[field] : fallback);
  return {
    name,
    dob,
    relation: oneOf('relation', RELATIONS, 'other'),
    gender: oneOf('gender', ['Male', 'Female', 'Other'], ''),
    bloodGroup: oneOf('bloodGroup', BLOOD_GROUPS, ''),
    allergies: text('allergies', 400),
    chronicConditions: text('chronicConditions', 400),
  };
};

/** Someone this account may book for, or an error. */
export const requireMember = async (id, userId) => {
  const member = mongoose.Types.ObjectId.isValid(String(id))
    ? await familyMemberModel.findOne({ _id: String(id), userId: String(userId), active: true })
    : null;
  if (!member) throw new RequestError('Family member not found', 404);
  return member;
};

/** Their details replace the account holder's on the booking; contact details stay the same. */
export const memberSnapshot = (account, member) => {
  const { email, phone, address } = account;
  const { name, gender, dob, bloodGroup, allergies, chronicConditions } = member;
  return {
    email, phone, address, name, gender, dob, bloodGroup, allergies, chronicConditions,
    emergencyContact: { name: account.name, phone: account.phone || '' },
  };
};

/** Matches what belongs to one person on a shared account. Older rows have no memberId. */
export const personFilter = (memberId) => ({ memberId: memberId ? String(memberId) : { $in: ['', null] } });

export const listFamily = route(async (req, res) => {
  res.json({ success: true, family: await familyMemberModel.find({ userId: req.userId, active: true }).sort({ createdAt: 1 }) });
});

export const addFamilyMember = route(async (req, res) => {
  const details = readMember(req.body);
  if ((await familyMemberModel.countDocuments({ userId: req.userId, active: true })) >= MAX_MEMBERS) {
    throw new RequestError(`You can add up to ${MAX_MEMBERS} people`);
  }
  const member = await familyMemberModel.create({ ...details, userId: req.userId });
  res.status(201).json({ success: true, message: `${member.name} added`, member });
});

export const updateFamilyMember = route(async (req, res) => {
  const member = await requireMember(req.params.id, req.userId);
  member.set(readMember(req.body));
  await member.save();
  res.json({ success: true, message: `${member.name} saved`, member });
});

export const removeFamilyMember = route(async (req, res) => {
  const member = await requireMember(req.params.id, req.userId);
  if (await appointmentModel.exists({ userId: req.userId, memberId: String(member._id), cancelled: false, isCompleted: false })) {
    throw new RequestError(`${member.name} has an upcoming visit. Cancel it first`);
  }
  member.active = false;
  await member.save();
  res.json({ success: true, message: `${member.name} removed` });
});
