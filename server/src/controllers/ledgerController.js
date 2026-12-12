const { z } = require('zod');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { computeBalances, simplifyDebts } = require('../services/balanceService');

const isObjectId = (v) => typeof v === 'string' && /^[a-f\d]{24}$/i.test(v);
const objectIdSchema = z.string().refine(isObjectId, 'Must be a valid ObjectId');

const createSettlementSchema = z
  .object({
    from: objectIdSchema.optional(), // defaults to the logged-in user
    to: objectIdSchema,
    amount: z.number().int().positive(), // paise
  })
  .strict();

const isMember = (group, userId) => group.members.some((m) => String(m) === String(userId));

// Balances are always derived from expenses + settlements, never stored.
const loadLedger = async (group) => {
  const [expenses, settlements, users] = await Promise.all([
    Expense.find({ group: group._id }),
    Settlement.find({ group: group._id }),
    User.find({ _id: { $in: group.members } }).select('name email'),
  ]);

  const balances = computeBalances(group.members, expenses, settlements);
  const names = {};
  users.forEach((u) => {
    names[String(u._id)] = { id: u._id, name: u.name, email: u.email };
  });
  return { balances, names };
};

const getBalances = async (req, res, next) => {
  try {
    const { balances, names } = await loadLedger(req.group);
    const result = Object.entries(balances).map(([id, balance]) => ({ user: names[id], balance }));
    res.json({ balances: result });
  } catch (err) {
    next(err);
  }
};

const getSimplified = async (req, res, next) => {
  try {
    const { balances, names } = await loadLedger(req.group);
    const transfers = simplifyDebts(balances).map((t) => ({
      from: names[t.from],
      to: names[t.to],
      amount: t.amount,
    }));
    res.json({ transfers });
  } catch (err) {
    next(err);
  }
};

const listExpenses = async (req, res, next) => {
  try {
    const expenses = await Expense.find({ group: req.group._id })
      .sort({ date: -1, createdAt: -1 })
      .populate('paidBy', 'name email')
      .populate('splits.user', 'name email');
    res.json({ expenses });
  } catch (err) {
    next(err);
  }
};

const deleteExpense = async (req, res, next) => {
  try {
    if (!isObjectId(req.params.expenseId)) throw new AppError('Invalid id', 400);

    const expense = await Expense.findOne({ _id: req.params.expenseId, group: req.group._id });
    if (!expense) throw new AppError('Expense not found', 404);

    // Only the person who paid, or the group creator, may delete an expense
    const uid = String(req.user._id);
    if (String(expense.paidBy) !== uid && String(req.group.createdBy) !== uid) {
      throw new AppError('Only the payer or the group creator can delete this expense', 403);
    }

    await expense.deleteOne();
    res.json({ message: 'Expense deleted' });
  } catch (err) {
    next(err);
  }
};

const createSettlement = async (req, res, next) => {
  try {
    const from = req.body.from || req.user._id;
    const { to, amount } = req.body;

    if (!isMember(req.group, from) || !isMember(req.group, to)) {
      throw new AppError('Both users must be group members', 400);
    }
    if (String(from) === String(to)) throw new AppError('Cannot settle with yourself', 400);

    // You can only record a payment you are part of
    const uid = String(req.user._id);
    if (String(from) !== uid && String(to) !== uid) {
      throw new AppError('You can only record settlements you are part of', 403);
    }

    const settlement = await Settlement.create({ group: req.group._id, from, to, amount });
    res.status(201).json({ settlement });
  } catch (err) {
    next(err);
  }
};

const listSettlements = async (req, res, next) => {
  try {
    const settlements = await Settlement.find({ group: req.group._id })
      .sort({ date: -1, createdAt: -1 })
      .populate('from', 'name email')
      .populate('to', 'name email');
    res.json({ settlements });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createSettlementSchema,
  getBalances,
  getSimplified,
  listExpenses,
  deleteExpense,
  createSettlement,
  listSettlements,
};