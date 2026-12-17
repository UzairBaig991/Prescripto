import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
const counterModel = mongoose.models.counter || mongoose.model('counter', counterSchema);

/** Next number in a yearly series, e.g. RCT-2026-000042. */
export const nextNumber = async (prefix, now = new Date()) => {
  const series = `${prefix}-${now.getFullYear()}`;
  const bump = () =>
    counterModel.findOneAndUpdate({ _id: series }, { $inc: { seq: 1 } }, { new: true, upsert: true });
  let counter;
  try {
    counter = await bump();
  } catch (error) {
    // Two first-ever requests can race to insert the counter; the loser retries.
    if (error?.code !== 11000) throw error;
    counter = await bump();
  }
  return `${series}-${String(counter.seq).padStart(6, '0')}`;
};

export default counterModel;
