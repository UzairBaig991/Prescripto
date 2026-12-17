import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
const counterModel = mongoose.models.counter || mongoose.model('counter', counterSchema);

/** Next whole number in a named series, starting at 1. Never repeats. */
export const nextInSeries = async (series) => {
  const bump = () =>
    counterModel.findOneAndUpdate({ _id: series }, { $inc: { seq: 1 } }, { returnDocument: 'after', upsert: true });
  let counter;
  try {
    counter = await bump();
  } catch (error) {
    // Two first-ever requests can race to insert the counter; the loser retries.
    if (error?.code !== 11000) throw error;
    counter = await bump();
  }
  return counter.seq;
};

/** Next number in a yearly series, e.g. RCT-2026-000042. */
export const nextNumber = async (prefix, now = new Date()) => {
  const series = `${prefix}-${now.getFullYear()}`;
  return `${series}-${String(await nextInSeries(series)).padStart(6, '0')}`;
};

export default counterModel;
