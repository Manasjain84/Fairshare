require('dotenv').config();
process.env.JWT_SECRET = 'expense-route-test-secret';

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Group = require('../models/Group');
const Expense = require('../models/Expense');

let group;
let actor;
let payer;
let participant;

const tokenFor = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET);
const expenseUrl = (id = group._id) => `/api/groups/${id}/expenses`;

const sendExpense = (body, user = actor, id) =>
  request(app)
    .post(expenseUrl(id))
    .set('Authorization', `Bearer ${tokenFor(user)}`)
    .send(body);

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: 'fairshare_test' });
  // Safety guard: these tests delete data, so never run them on the real database
  if (mongoose.connection.name !== 'fairshare_test') {
    throw new Error('Tests must run against the fairshare_test database');
  }
}, 30000);

beforeEach(async () => {
    if (mongoose.connection.name !== 'fairshare_test') {
    throw new Error('Tests must run against the fairshare_test database');
  }
  await mongoose.connection.dropDatabase();
  [actor, payer, participant] = await User.create([
    { name: 'Actor', email: 'actor@example.com', passwordHash: 'hash' },
    { name: 'Payer', email: 'payer@example.com', passwordHash: 'hash' },
    { name: 'Participant', email: 'participant@example.com', passwordHash: 'hash' },
  ]);
  group = await Group.create({
    name: 'Trip',
    members: [actor._id, payer._id, participant._id],
    createdBy: actor._id,
  });
});

afterAll(async () => {
  if (mongoose.connection.name === 'fairshare_test') {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

describe('POST /api/groups/:id/expenses', () => {
  test('saves equal splits and defaults the payer to the authenticated user', async () => {
    const response = await sendExpense({
      description: 'Dinner',
      amount: 1001,
      splitType: 'equal',
      participants: [String(actor._id), String(participant._id)],
    });

    expect(response.status).toBe(201);
    expect(response.body.expense.paidBy).toBe(String(actor._id));
    expect(response.body.expense.splits.map((split) => split.amount)).toEqual([501, 500]);
    expect(await Expense.countDocuments()).toBe(1);
  });

  test('accepts an explicit member payer and saves exact splits', async () => {
    const response = await sendExpense({
      description: 'Hotel',
      amount: 1000,
      paidBy: String(payer._id),
      splitType: 'exact',
      participants: [
        { user: String(actor._id), amount: 400 },
        { user: String(participant._id), amount: 600 },
      ],
    });

    expect(response.status).toBe(201);
    expect(response.body.expense.paidBy).toBe(String(payer._id));
    expect(response.body.expense.splits.map((split) => split.amount)).toEqual([400, 600]);
  });

  test('saves percentage splits computed by splitService', async () => {
    const response = await sendExpense({
      description: 'Groceries',
      amount: 1000,
      splitType: 'percentage',
      participants: [
        { user: String(actor._id), percentage: 25 },
        { user: String(participant._id), percentage: 75 },
      ],
    });

    expect(response.status).toBe(201);
    expect(response.body.expense.splits.map((split) => split.amount)).toEqual([250, 750]);
  });

  test('requires authentication', async () => {
    const response = await request(app).post(expenseUrl()).send({});
    expect(response.status).toBe(401);
    expect(await Expense.countDocuments()).toBe(0);
  });

  test('rejects invalid group and participant ObjectIds', async () => {
    const invalidGroup = await sendExpense({}, actor, 'invalid');
    expect(invalidGroup.status).toBe(400);

    const invalidParticipant = await sendExpense({
      description: 'Dinner',
      amount: 100,
      splitType: 'equal',
      participants: ['not-an-object-id'],
    });
    expect(invalidParticipant.status).toBe(400);
    expect(await Expense.countDocuments()).toBe(0);
  });

  test('rejects a missing group', async () => {
    const response = await sendExpense({}, actor, new mongoose.Types.ObjectId());
    expect(response.status).toBe(404);
    expect(await Expense.countDocuments()).toBe(0);
  });

  test('rejects a payer or participant who is not a group member', async () => {
    const stranger = await User.create({
      name: 'Stranger',
      email: 'stranger@example.com',
      passwordHash: 'hash',
    });
    const nonMemberPayer = await sendExpense({
      description: 'Dinner',
      amount: 100,
      paidBy: String(stranger._id),
      splitType: 'equal',
      participants: [String(actor._id)],
    });
    expect(nonMemberPayer.status).toBe(400);

    const nonMemberParticipant = await sendExpense({
      description: 'Dinner',
      amount: 100,
      splitType: 'equal',
      participants: [String(stranger._id)],
    });
    expect(nonMemberParticipant.status).toBe(400);
    expect(await Expense.countDocuments()).toBe(0);
  });

  test('rejects malformed or inconsistent split input without saving', async () => {
    const invalidType = await sendExpense({
      description: 'Dinner',
      amount: 100,
      splitType: 'shares',
      participants: [String(actor._id)],
    });
    expect(invalidType.status).toBe(400);

    const duplicateParticipants = await sendExpense({
      description: 'Dinner',
      amount: 100,
      splitType: 'equal',
      participants: [String(actor._id), String(actor._id)],
    });
    expect(duplicateParticipants.status).toBe(400);

    const invalidExactTotal = await sendExpense({
      description: 'Dinner',
      amount: 100,
      splitType: 'exact',
      participants: [
        { user: String(actor._id), amount: 40 },
        { user: String(participant._id), amount: 50 },
      ],
    });
    expect(invalidExactTotal.status).toBe(400);
    expect(await Expense.countDocuments()).toBe(0);
  });
});
