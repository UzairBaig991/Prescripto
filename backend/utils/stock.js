// Medicine stock rules. Dates are clinic dates (YYYY-MM-DD), so they compare as text.

export const EXPIRY_WARNING_DAYS = 60;

export const isUsable = (batch, today) => batch.quantity > 0 && batch.expiry >= today;

/** Units that may be handed out: expired ones never count. */
export const usableStock = (batches, today) =>
  (batches || []).reduce((sum, batch) => sum + (isUsable(batch, today) ? batch.quantity : 0), 0);

/** Which batches to take from, soonest to expire first. Null when there isn't enough. */
export const planTake = (batches, quantity, today) => {
  let left = quantity;
  const taken = [];
  for (const batch of [...batches].filter((row) => isUsable(row, today)).sort((a, b) => a.expiry.localeCompare(b.expiry))) {
    if (left <= 0) break;
    const amount = Math.min(left, batch.quantity);
    taken.push({ batchId: String(batch._id), quantity: amount });
    left -= amount;
  }
  return left > 0 ? null : taken;
};

/** What the pharmacist needs to act on. `soon` is the last date that counts as expiring soon. */
export const stockAlerts = (medicine, today, soon) => {
  const stock = usableStock(medicine.batches, today);
  const held = (medicine.batches || []).filter((batch) => batch.quantity > 0);
  return {
    stock,
    low: stock <= medicine.reorderLevel,
    expired: held.filter((batch) => batch.expiry < today).reduce((sum, batch) => sum + batch.quantity, 0),
    expiring: held.filter((batch) => batch.expiry >= today && batch.expiry <= soon).reduce((sum, batch) => sum + batch.quantity, 0),
  };
};
