const { z } = require('zod');
const Expense = require('../models/Expense');
const AppError = require('../utils/AppError');
const { buildSplits } = require('../services/splitService');

const isObjectId = (value) => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
const objectIdSchema = z.string().refine(isObjectId, 'Must be a valid ObjectId');

const commonFields = {
  description: z.string().trim().min(1).max(100),
  amount: z.number().int().positive(),
  paidBy: objectIdSchema.optional(),
};

const createExpenseSchema = z.discriminatedUnion('splitType', [
  z.object({
    ...commonFields,
    splitType: z.literal('equal'),
    participants: z.array(objectIdSchema).min(1),
  }).strict(),
  z.object({
    ...commonFields,
    splitType: z.literal('exact'),
    participants: z.array(z.object({
      user: objectIdSchema,
      amount: z.number().int().nonnegative(),
    }).strict()).min(1),
  }).strict(),
  z.object({
    ...commonFields,
    splitType: z.literal('percentage'),
    participants: z.array(z.object({
      user: objectIdSchema,
      percentage: z.number().finite().nonnegative(),
    }).strict()).min(1),
  }).strict(),
]);

const validateGroupId = (req, res, next) => {
  if (!isObjectId(req.params.id)) return next(new AppError('Invalid id', 400));
  return next();
};

const createExpense = async (req, res, next) => {
  try {
    const paidBy = req.body.paidBy || req.user._id;
    const isMember = (userId) => req.group.members.some((member) => String(member) === String(userId));

    if (!isMember(paidBy)) throw new AppError('Payer must be a group member', 400);

    const participantIds = req.body.participants.map((participant) =>
      typeof participant === 'string' ? participant : participant.user
    );
    if (!participantIds.every(isMember)) {
      throw new AppError('All split participants must be group members', 400);
    }

    const splits = buildSplits(req.body.splitType, req.body.amount, req.body.participants);
    const expense = await Expense.create({
      group: req.group._id,
      description: req.body.description,
      amount: req.body.amount,
      paidBy,
      splitType: req.body.splitType,
      splits,
    });

    res.status(201).json({ expense });
  } catch (err) {
    next(err);
  }
};

module.exports = { createExpenseSchema, validateGroupId, createExpense };
