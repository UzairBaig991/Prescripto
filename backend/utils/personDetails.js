import mongoose from 'mongoose';
import familyMemberModel from '../models/familyMemberModel.js';
import userModel from '../models/userModel.js';

/** Allergies on file today. The booking only holds a copy from the day it was made. */
export const currentAllergies = async (visit) => {
  const saved = visit.userData?.allergies || '';
  if (visit.memberId) return (await familyMemberModel.findById(visit.memberId).select('allergies').lean())?.allergies ?? saved;
  // Walk-ins without an account have an ID that isn't an ObjectId.
  if (!mongoose.Types.ObjectId.isValid(visit.userId)) return saved;
  return (await userModel.findById(visit.userId).select('allergies').lean())?.allergies ?? saved;
};
