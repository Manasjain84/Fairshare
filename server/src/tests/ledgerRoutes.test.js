require('dotenv').config();
process.env.JWT_SECRET = 'ledger-route-test-secret';

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const User = require('../models/User');
const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');

let mongo;
let group;
let creator;
let payer;
let debtor;
let outsider;

const tokenFor = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET);
const groupUrl = (suffix = '') => `/api/groups/${group._id}${suffix}`;
const api = (method, url, user) =>
  request(app)[method](url).set('Authorization', `Bearer ${tokenFor(user)}`);

const createExpense = (paidBy = payer) =>
  Expense.create({
    group: group._id,
    description: 'Dinner',
    amount: 1000,
    paidBy: paidBy._id,
    splitType: 'exact',
    splits: [
      { user: payer._id, amount: 0 },
      { user: debtor._id, amount: 1000 },
    ],
  });

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: 'fairshare_test' });
  if (mongoose.connection.name !== 'fairshare_test') {
    throw new Error('Tests must run against the fairshare_test database');
  }
}, 30000);

beforeEach(async () => {
  if (mongoose.connection.name !== 'fairshare_test') {
    throw new Error('Refusing to clear a database other than fairshare_test');
  }
  await mongoose.connection.dropDatabase();
  [creator, payer, debtor, outsider] = await User.create([
    { name: 'Creator', email: 'creator@example.com', passwordHash: 'hash' },
    { name: 'Payer', email: 'payer@example.com', passwordHash: 'hash' },
    { name: 'Debtor', email: 'debtor@example.com', passwordHash: 'hash' },
    { name: 'Outsider', email: 'outsider@example.com', passwordHash: 'hash' },
  ]);
  group = await Group.create({
    name: 'Trip',
    members: [creator._id, payer._id, debtor._id],
    createdBy: creator._id,
  });
});

afterAll(async () => {
  // Only ever drop the dedicated test database
  if (mongoose.connection.name === 'fairshare_test') {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

describe('group ledger routes', () => {
  test('returns balances and simplified transfers after an expense', async () => {
    await createExpense();

    const balancesResponse = await api('get', groupUrl('/balances'), creator);
    expect(balancesResponse.status).toBe(200);
    const balances = Object.fromEntries(
      balancesResponse.body.balances.map(({ user, balance }) => [user.id, balance])
    );
    expect(balances[String(payer._id)]).toBe(1000);
    expect(balances[String(debtor._id)]).toBe(-1000);
    expect(balances[String(creator._id)]).toBe(0);

    const simplifyResponse = await api('get', groupUrl('/simplify'), creator);
    expect(simplifyResponse.status).toBe(200);
    expect(simplifyResponse.body.transfers).toEqual([
      {
        from: expect.objectContaining({ id: String(debtor._id) }),
        to: expect.objectContaining({ id: String(payer._id) }),
        amount: 1000,
      },
    ]);
  });

  test('returns group expenses', async () => {
    const expense = await createExpense();

    const response = await api('get', groupUrl('/expenses'), creator);

    expect(response.status).toBe(200);
    expect(response.body.expenses).toHaveLength(1);
    expect(response.body.expenses[0]._id).toBe(String(expense._id));
    expect(response.body.expenses[0].paidBy.name).toBe('Payer');
  });

  test('returns zero balances after a settlement', async () => {
    await createExpense();
    const settlementResponse = await api('post', groupUrl('/settlements'), debtor).send({
      from: String(debtor._id),
      to: String(payer._id),
      amount: 1000,
    });

    expect(settlementResponse.status).toBe(201);
    expect(await Settlement.countDocuments({ group: group._id })).toBe(1);

    const balancesResponse = await api('get', groupUrl('/balances'), creator);
    expect(balancesResponse.status).toBe(200);
    expect(balancesResponse.body.balances.every(({ balance }) => balance === 0)).toBe(true);
  });

  test('returns 404 to a non-member', async () => {
    const response = await api('get', groupUrl('/balances'), outsider);
    expect(response.status).toBe(404);
  });

  test('rejects self-settlements and settlements with non-members', async () => {
    const selfSettlement = await api('post', groupUrl('/settlements'), debtor).send({
      to: String(debtor._id),
      amount: 100,
    });
    expect(selfSettlement.status).toBe(400);

    const nonMemberSettlement = await api('post', groupUrl('/settlements'), debtor).send({
      to: String(outsider._id),
      amount: 100,
    });
    expect(nonMemberSettlement.status).toBe(400);
    expect(await Settlement.countDocuments({ group: group._id })).toBe(0);
  });

  test('forbids recording a settlement when the authenticated user is not involved', async () => {
    const response = await api('post', groupUrl('/settlements'), creator).send({
      from: String(payer._id),
      to: String(debtor._id),
      amount: 100,
    });
    expect(response.status).toBe(403);
    expect(await Settlement.countDocuments({ group: group._id })).toBe(0);
  });

  test('allows the payer and creator to delete expenses, but forbids other members', async () => {
    const payerExpense = await createExpense();
    const payerDelete = await api('delete', groupUrl(`/expenses/${payerExpense._id}`), payer);
    expect(payerDelete.status).toBe(200);
    expect(await Expense.exists({ _id: payerExpense._id })).toBeNull();

    const creatorExpense = await createExpense();
    const creatorDelete = await api('delete', groupUrl(`/expenses/${creatorExpense._id}`), creator);
    expect(creatorDelete.status).toBe(200);
    expect(await Expense.exists({ _id: creatorExpense._id })).toBeNull();

    const protectedExpense = await createExpense();
    const forbiddenDelete = await api('delete', groupUrl(`/expenses/${protectedExpense._id}`), debtor);
    expect(forbiddenDelete.status).toBe(403);
    expect(await Expense.exists({ _id: protectedExpense._id })).not.toBeNull();
  });
});
