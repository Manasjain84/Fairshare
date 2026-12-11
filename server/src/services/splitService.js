const AppError = require('../utils/AppError');

const fail = (msg) => {
  throw new AppError(msg, 400);
};

const assertAmount = (amount) => {
  if (!Number.isInteger(amount) || amount < 1) {
    fail('Amount must be a positive integer (paise)');
  }
};

const assertUnique = (ids) => {
  const keys = ids.map(String);
  if (new Set(keys).size !== keys.length) fail('Duplicate users in split');
};

// Equal split. Leftover paise go one each to the first N users, in the order given.
// Example: 1000 among 3 -> [334, 333, 333]
const splitEqual = (amount, userIds) => {
  assertAmount(amount);
  if (!Array.isArray(userIds) || userIds.length === 0) fail('At least one participant is required');
  assertUnique(userIds);

  const n = userIds.length;
  const base = Math.floor(amount / n);
  const remainder = amount % n;

  return userIds.map((user, i) => ({ user, amount: base + (i < remainder ? 1 : 0) }));
};

// Exact split. The caller gives each user's share in paise; the shares must sum to the total.
const splitExact = (amount, entries) => {
  assertAmount(amount);
  if (!Array.isArray(entries) || entries.length === 0) fail('At least one participant is required');
  assertUnique(entries.map((e) => e.user));

  entries.forEach((e) => {
    if (!Number.isInteger(e.amount) || e.amount < 0) {
      fail('Each exact share must be a non-negative integer (paise)');
    }
  });

  const total = entries.reduce((sum, e) => sum + e.amount, 0);
  if (total !== amount) fail('Exact shares must add up to the expense amount');

  return entries.map((e) => ({ user: e.user, amount: e.amount }));
};

// Percentage split. Percentages (max 2 decimals) are converted to basis points
// (1% = 100 bp) so all arithmetic is on integers. Rounding uses the largest
// remainder method: everyone gets the floor, then leftover paise go to the
// users with the biggest fractional parts (ties: earlier in the list).
const splitPercentage = (amount, entries) => {
  assertAmount(amount);
  if (!Array.isArray(entries) || entries.length === 0) fail('At least one participant is required');
  assertUnique(entries.map((e) => e.user));

  const bps = entries.map((e) => {
    const p = Number(e.percentage);
    const bp = Math.round(p * 100);
    if (!Number.isFinite(p) || p < 0 || Math.abs(p * 100 - bp) > 1e-6) {
      fail('Percentages must be non-negative with at most 2 decimal places');
    }
    return bp;
  });

  if (bps.reduce((sum, bp) => sum + bp, 0) !== 10000) fail('Percentages must add up to 100');

  const parts = bps.map((bp) => {
    const raw = amount * bp;
    return { base: Math.floor(raw / 10000), frac: raw % 10000 };
  });

  let leftover = amount - parts.reduce((sum, p) => sum + p.base, 0);
  const order = parts
    .map((p, i) => ({ i, frac: p.frac }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);

  for (let k = 0; k < leftover; k += 1) parts[order[k].i].base += 1;

  return entries.map((e, i) => ({ user: e.user, amount: parts[i].base }));
};

// Single entry point used by the expense controller.
// participants: equal -> [userId, ...]; exact -> [{user, amount}]; percentage -> [{user, percentage}]
const buildSplits = (splitType, amount, participants) => {
  switch (splitType) {
    case 'equal':
      return splitEqual(amount, participants);
    case 'exact':
      return splitExact(amount, participants);
    case 'percentage':
      return splitPercentage(amount, participants);
    default:
      return fail('Invalid split type');
  }
};

module.exports = { splitEqual, splitExact, splitPercentage, buildSplits };