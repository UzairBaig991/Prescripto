import mongoose from 'mongoose';
import expenseModel, { EXPENSE_CATEGORIES } from '../models/expenseModel.js';
import { readPaging } from '../utils/appointmentSearch.js';
import { logAudit } from '../utils/auditLog.js';
import { formatRs, parseAmount, round2 } from '../utils/billing.js';
import { RequestError, route } from '../utils/httpErrors.js';
import { localDateKey } from '../utils/reminderScheduler.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const text = (value, max) => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

export const listExpenses = route(async (req, res) => {
  const { category } = req.query;
  const [from, to] = [String(req.query.from || ''), String(req.query.to || '')];
  const date = { ...(DAY.test(from) ? { $gte: from } : {}), ...(DAY.test(to) ? { $lte: to } : {}) };
  const filter = {
    ...(Object.keys(date).length ? { date } : {}),
    ...(EXPENSE_CATEGORIES.includes(category) ? { category } : {}),
  };
  const { page, limit, skip } = readPaging(req.query);
  const [expenses, total, sums] = await Promise.all([
    expenseModel.find(filter).select('-requestId').sort({ date: -1, _id: -1 }).skip(skip).limit(limit),
    expenseModel.countDocuments(filter),
    expenseModel.aggregate([{ $match: { ...filter, voidedAt: null } }, { $group: { _id: null, amount: { $sum: '$amount' } } }]),
  ]);
  res.json({ success: true, expenses, total, page, pages: Math.max(1, Math.ceil(total / limit)), amount: round2(sums[0]?.amount) });
});

export const createExpense = route(async (req, res) => {
  const amount = parseAmount(req.body?.amount);
  if (amount === null) throw new RequestError('Please enter a valid amount', 400);
  const category = String(req.body?.category || '');
  if (!EXPENSE_CATEGORIES.includes(category)) throw new RequestError('Please choose what it was for', 400);
  const date = String(req.body?.date || '');
  const parsed = new Date(`${date}T00:00:00.000Z`);
  const real = DAY.test(date) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
  if (!real || date > localDateKey(new Date()) || date < '2000-01-01') throw new RequestError('Please choose a date that is not in the future', 400);
  const requestId = String(req.body?.requestId || '');
  if (!/^[\w-]{8,64}$/.test(requestId)) throw new RequestError('Please refresh the page and try again', 400);
  let expense;
  try {
    expense = await expenseModel.create({
      requestId,
      amount,
      category,
      date,
      paidTo: text(req.body?.paidTo, 100),
      note: text(req.body?.note, 300),
      addedByName: req.actor.name,
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    return res.json({ success: true, message: 'Expense saved' });
  }
  await logAudit(req.actor, 'expense.added', `${formatRs(amount)} for ${category} on ${date}${expense.paidTo && `, paid to ${expense.paidTo}`}`, expense._id);
  return res.status(201).json({ success: true, message: 'Expense saved' });
});

export const voidExpense = route(async (req, res) => {
  const reason = text(req.body?.reason, 200);
  if (reason.length < 3) throw new RequestError('Please give a reason', 400);
  const expense = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await expenseModel.findOneAndUpdate(
        { _id: req.params.id, voidedAt: null },
        { voidedAt: new Date(), voidReason: reason },
        { returnDocument: 'after' }
      )
    : null;
  if (!expense) throw new RequestError('Expense not found, or already voided', 404);
  await logAudit(req.actor, 'expense.voided', `Voided ${formatRs(expense.amount)} for ${expense.category} on ${expense.date}: ${reason}`, expense._id);
  res.json({ success: true, message: 'Expense voided' });
});

/** Spending between two clinic dates, both included, for the income report. */
export const spendingBetween = async (from, to) => {
  const rows = await expenseModel.aggregate([
    { $match: { voidedAt: null, date: { $gte: from, $lte: to } } },
    { $group: { _id: '$category', amount: { $sum: '$amount' } } },
    { $sort: { amount: -1 } },
  ]);
  return rows.map((row) => ({ category: row._id, amount: round2(row.amount) }));
};
