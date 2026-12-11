// Net balance per member, in paise.
//   positive -> the group owes this person
//   negative -> this person owes the group
// Balances are always derived from expenses and settlements, never stored.
const computeBalances = (memberIds, expenses, settlements) => {
  const balances = {};
  memberIds.forEach((id) => {
    balances[String(id)] = 0;
  });

  const add = (id, delta) => {
    const key = String(id);
    if (!(key in balances)) throw new Error(`User ${key} is not a group member`);
    balances[key] += delta;
  };

  expenses.forEach((e) => {
    add(e.paidBy, e.amount); // the payer fronted the whole amount
    e.splits.forEach((s) => add(s.user, -s.amount)); // everyone owes their share
  });

  // A settlement means "from" paid "to" in real life:
  // the payer's debt shrinks (+), the receiver's credit shrinks (-).
  settlements.forEach((s) => {
    add(s.from, s.amount);
    add(s.to, -s.amount);
  });

  return balances;
};

// Greedy simplification: repeatedly match the largest debtor with the largest
// creditor and settle as much as possible between them. Each step fully settles
// at least one person, so the result has at most (people with a non-zero balance - 1)
// payments. This is NOT guaranteed to be the true minimum (that problem is NP-hard).
// Ties are broken by user id so the output is deterministic.
const simplifyDebts = (balances) => {
  const entries = Object.entries(balances);
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  if (total !== 0) throw new Error('Balances must sum to zero');

  const byAmountThenId = (a, b) => b.amount - a.amount || (a.user < b.user ? -1 : 1);

  const creditors = entries
    .filter(([, v]) => v > 0)
    .map(([user, v]) => ({ user, amount: v }));
  const debtors = entries
    .filter(([, v]) => v < 0)
    .map(([user, v]) => ({ user, amount: -v }));

  const transfers = [];
  while (creditors.length && debtors.length) {
    creditors.sort(byAmountThenId);
    debtors.sort(byAmountThenId);

    const c = creditors[0];
    const d = debtors[0];
    const amount = Math.min(c.amount, d.amount);

    transfers.push({ from: d.user, to: c.user, amount });
    c.amount -= amount;
    d.amount -= amount;

    if (c.amount === 0) creditors.shift();
    if (d.amount === 0) debtors.shift();
  }
  return transfers;
};

module.exports = { computeBalances, simplifyDebts };