import appointmentModel from '../models/appointmentModel.js';

export const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Page numbers from a query string, always within sensible limits. */
export const readPaging = (query, { size = 25, max = 500 } = {}) => {
  const limit = Math.min(max, Math.max(1, parseInt(query.limit, 10) || size));
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  return { page, limit, skip: (page - 1) * limit };
};

const STATUS_FILTERS = {
  Upcoming: { cancelled: false, isCompleted: false },
  Completed: { cancelled: false, isCompleted: true },
  Cancelled: { cancelled: true, noShow: { $ne: true } },
  Missed: { noShow: true },
};

/** One page of appointments for a list screen, searched in the database rather than the browser. */
export const searchAppointments = async (query, scope = {}) => {
  const filter = { ...scope, ...(Object.hasOwn(STATUS_FILTERS, String(query.status)) ? STATUS_FILTERS[query.status] : {}) };
  if (query.mode === 'Video') filter.consultationType = 'video';
  if (query.mode === 'In-Clinic') filter.consultationType = { $ne: 'video' };

  const text = String(query.q || '').trim().slice(0, 60);
  if (text) {
    const pattern = { $regex: escapeRegex(text), $options: 'i' };
    filter.$or = ['bookingRef', 'userData.name', 'userData.email', 'userData.phone', 'docData.name', 'docData.speciality', 'reason'].map(
      (field) => ({ [field]: pattern })
    );
  }

  const { page, limit, skip } = readPaging(query);
  const sort = query.sort === 'priority' ? { triageScore: -1, date: -1, _id: -1 } : { date: -1, _id: -1 };
  const [appointments, total] = await Promise.all([
    appointmentModel.find(filter).sort(sort).skip(skip).limit(limit),
    appointmentModel.countDocuments(filter),
  ]);
  return { appointments, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
};
