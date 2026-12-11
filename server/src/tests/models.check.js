const mongoose = require('mongoose');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');

const id = () => new mongoose.Types.ObjectId();
const [a, b, g] = [id(), id(), id()];

(async () => {
  const bad = new Expense({ group: g, description: 'x', amount: 1000, paidBy: a,
    splitType: 'exact', splits: [{ user: a, amount: 400 }, { user: b, amount: 500 }] });
  console.log('sum mismatch ->', (await bad.validate().catch((e) => e.message)) || 'PASSED (bad)');

  const dup = new Expense({ group: g, description: 'x', amount: 1000, paidBy: a,
    splitType: 'exact', splits: [{ user: a, amount: 500 }, { user: a, amount: 500 }] });
  console.log('duplicate user ->', (await dup.validate().catch((e) => e.message)) || 'PASSED (bad)');

  const self = new Settlement({ group: g, from: a, to: a, amount: 100 });
  console.log('self settle ->', (await self.validate().catch((e) => e.message)) || 'PASSED (bad)');

  const missing = new Settlement({ group: g, to: a, amount: 100 });
  console.log('missing from ->', (await missing.validate().catch((e) => e.message)) || 'PASSED (bad)');
})();