const { computeBalances, simplifyDebts } = require('../services/balanceService');

const members = ['aman', 'riya', 'karan'];

// Dinner: Aman paid 900, split equally. Hotel: Riya paid 600, split equally.
const expenses = [
  {
    paidBy: 'aman',
    amount: 90000,
    splits: [
      { user: 'aman', amount: 30000 },
      { user: 'riya', amount: 30000 },
      { user: 'karan', amount: 30000 },
    ],
  },
  {
    paidBy: 'riya',
    amount: 60000,
    splits: [
      { user: 'aman', amount: 20000 },
      { user: 'riya', amount: 20000 },
      { user: 'karan', amount: 20000 },
    ],
  },
];

const sumValues = (obj) => Object.values(obj).reduce((s, v) => s + v, 0);

const applyTransfers = (balances, transfers) => {
  const b = { ...balances };
  transfers.forEach((t) => {
    b[t.from] += t.amount;
    b[t.to] -= t.amount;
  });
  return b;
};

describe('computeBalances', () => {
  test('matches the worked example', () => {
    const b = computeBalances(members, expenses, []);
    expect(b).toEqual({ aman: 40000, riya: 10000, karan: -50000 });
  });

  test('balances always sum to zero', () => {
    expect(sumValues(computeBalances(members, expenses, []))).toBe(0);
  });

  test('a settlement reduces the debt', () => {
    const settlements = [{ from: 'karan', to: 'aman', amount: 40000 }];
    const b = computeBalances(members, expenses, settlements);
    expect(b).toEqual({ aman: 0, riya: 10000, karan: -10000 });
  });

  test('no expenses means everyone is at zero', () => {
    expect(computeBalances(members, [], [])).toEqual({ aman: 0, riya: 0, karan: 0 });
  });

  test('rejects a user who is not a member', () => {
    const bad = [{ paidBy: 'stranger', amount: 100, splits: [{ user: 'aman', amount: 100 }] }];
    expect(() => computeBalances(members, bad, [])).toThrow('not a group member');
  });
});

describe('simplifyDebts', () => {
  test('worked example gives two payments', () => {
    const balances = computeBalances(members, expenses, []);
    expect(simplifyDebts(balances)).toEqual([
      { from: 'karan', to: 'aman', amount: 40000 },
      { from: 'karan', to: 'riya', amount: 10000 },
    ]);
  });

  test('everyone settled returns no payments', () => {
    expect(simplifyDebts({ a: 0, b: 0 })).toEqual([]);
  });

  test('a chain collapses to one payment', () => {
    // A owes B 100, B owes C 100 -> A just pays C
    expect(simplifyDebts({ A: -100, B: 0, C: 100 })).toEqual([{ from: 'A', to: 'C', amount: 100 }]);
  });

  test('a cycle cancels out completely', () => {
    // A owes B, B owes C, C owes A, all equal -> everyone nets to zero
    expect(simplifyDebts({ A: 0, B: 0, C: 0 })).toEqual([]);
  });

  test('rejects balances that do not sum to zero', () => {
    expect(() => simplifyDebts({ a: 100, b: -50 })).toThrow('sum to zero');
  });

  test('known greedy case still settles everyone within n-1 payments', () => {
    const balances = { a: 5, b: 4, c: -4, d: -3, e: -2 };
    const transfers = simplifyDebts(balances);
    expect(transfers.length).toBeLessThanOrEqual(4);
    Object.values(applyTransfers(balances, transfers)).forEach((v) => expect(v).toBe(0));
  });

  test('random balances: everyone ends at zero, at most n-1 payments', () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let run = 0; run < 200; run += 1) {
      const n = 2 + Math.floor(rand() * 9);
      const balances = {};
      let running = 0;
      for (let i = 0; i < n - 1; i += 1) {
        const v = Math.floor(rand() * 20001) - 10000;
        balances[`u${i}`] = v;
        running += v;
      }
      balances[`u${n - 1}`] = -running;

      const transfers = simplifyDebts(balances);
      const nonZero = Object.values(balances).filter((v) => v !== 0).length;

      expect(transfers.length).toBeLessThanOrEqual(Math.max(nonZero - 1, 0));
      Object.values(applyTransfers(balances, transfers)).forEach((v) => expect(v).toBe(0));
      transfers.forEach((t) => expect(t.amount).toBeGreaterThan(0));
    }
  });
});