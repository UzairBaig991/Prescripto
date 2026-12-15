// In-memory TTL slot lock manager to prevent double-booking during checkout
const DEFAULT_TTL_MS = 3 * 60 * 1000; // 3 minutes
const locks = new Map(); // key: `${docId}|${slotDate}|${slotTime}` -> { userId, expiresAt }

const makeKey = (docId, slotDate, slotTime) => `${docId}|${slotDate}|${slotTime}`;

export const pruneExpiredLocks = (now = Date.now()) => {
  for (const [key, lock] of locks.entries()) {
    if (lock.expiresAt <= now) {
      locks.delete(key);
    }
  }
};

export const holdSlot = (docId, slotDate, slotTime, userId, ttlMs = DEFAULT_TTL_MS) => {
  const now = Date.now();
  pruneExpiredLocks(now);
  const key = makeKey(docId, slotDate, slotTime);
  const existing = locks.get(key);

  if (existing && existing.userId !== String(userId)) {
    return {
      acquired: false,
      expiresAt: existing.expiresAt,
      reason: 'Slot is currently being held by another patient',
    };
  }

  // A patient can only be checking out one slot at a time, so picking another
  // time frees the previous one instead of blocking it for everybody else.
  for (const [otherKey, lock] of locks.entries()) {
    if (otherKey !== key && lock.userId === String(userId)) locks.delete(otherKey);
  }

  const expiresAt = now + ttlMs;
  locks.set(key, { userId: String(userId), expiresAt });
  return { acquired: true, expiresAt };
};

export const releaseSlot = (docId, slotDate, slotTime, userId) => {
  const key = makeKey(docId, slotDate, slotTime);
  const existing = locks.get(key);
  if (!existing) return false;
  if (!userId || existing.userId === String(userId)) {
    locks.delete(key);
    return true;
  }
  return false;
};

export const isSlotLockedByOther = (docId, slotDate, slotTime, userId) => {
  const now = Date.now();
  pruneExpiredLocks(now);
  const existing = locks.get(makeKey(docId, slotDate, slotTime));
  return Boolean(existing && existing.userId !== String(userId));
};

/**
 * Active holds for a doctor, safe to return from a public endpoint: other
 * patients' IDs are never exposed, only whether a hold belongs to the viewer.
 */
export const getActiveLocksForDoctor = (docId, viewerUserId = '') => {
  const now = Date.now();
  pruneExpiredLocks(now);
  const result = {};
  const prefix = `${docId}|`;
  for (const [key, lock] of locks.entries()) {
    if (key.startsWith(prefix)) {
      const [, slotDate, slotTime] = key.split('|');
      if (!result[slotDate]) result[slotDate] = [];
      result[slotDate].push({
        slotTime,
        expiresAt: lock.expiresAt,
        heldByYou: Boolean(viewerUserId) && lock.userId === String(viewerUserId),
      });
    }
  }
  return result;
};
