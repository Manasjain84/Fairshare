const {
  splitEqual,
  splitExact,
  splitPercentage,
  buildSplits,
} = require('../services/splitService');

const sum = (splits) => splits.reduce((s, x) => s + x.amount, 0);
const amounts = (splits) => splits.map((s) => s.amount);

describe('splitEqual', () => {
  test('divides evenly', () => {
    expect(amounts(splitEqual(900, ['a', 'b', 'c']))).toEqual([300, 300, 300]);
  });

  test('gives leftover paise to the first users', () => {
    expect(amounts(splitEqual(1000, ['a', 'b', 'c']))).toEqual([334, 333, 333]);
    expect(amounts(splitEqual(1001, ['a', 'b', 'c']))).toEqual([334, 334, 333]);
  });

  test('single participant gets everything', () => {
    expect(amounts(splitEqual(555, ['a']))).toEqual([555]);
  });

  test('always sums to the total (many cases)', () => {
    for (let n = 1; n <= 12; n += 1) {
      for (let amount = 1; amount <= 500; amount += 7) {
        const users = Array.from({ length: n }, (_, i) => `u${i}`);
        expect(sum(splitEqual(amount, users))).toBe(amount);
      }
    }
  });

  test('rejects bad input', () => {
    expect(() => splitEqual(0, ['a'])).toThrow('positive integer');
    expect(() => splitEqual(10.5, ['a'])).toThrow('positive integer');
    expect(() => splitEqual(100, [])).toThrow('At least one');
    expect(() => splitEqual(100, ['a', 'a'])).toThrow('Duplicate');
  });
});

describe('splitExact', () => {
  test('accepts shares that add up', () => {
    const res = splitExact(1000, [
      { user: 'a', amount: 400 },
      { user: 'b', amount: 600 },
    ]);
    expect(amounts(res)).toEqual([400, 600]);
  });

  test('rejects shares that do not add up', () => {
    expect(() =>
      splitExact(1000, [
        { user: 'a', amount: 400 },
        { user: 'b', amount: 500 },
      ])
    ).toThrow('add up');
  });

  test('rejects negative, fractional and duplicate shares', () => {
    expect(() => splitExact(100, [{ user: 'a', amount: -1 }, { user: 'b', amount: 101 }])).toThrow('non-negative');
    expect(() => splitExact(100, [{ user: 'a', amount: 50.5 }, { user: 'b', amount: 49.5 }])).toThrow('non-negative');
    expect(() => splitExact(100, [{ user: 'a', amount: 50 }, { user: 'a', amount: 50 }])).toThrow('Duplicate');
  });
});

describe('splitPercentage', () => {
  test('simple 50/50', () => {
    const res = splitPercentage(1000, [
      { user: 'a', percentage: 50 },
      { user: 'b', percentage: 50 },
    ]);
    expect(amounts(res)).toEqual([500, 500]);
  });

  test('thirds still sum exactly', () => {
    const res = splitPercentage(1000, [
      { user: 'a', percentage: 33.33 },
      { user: 'b', percentage: 33.33 },
      { user: 'c', percentage: 33.34 },
    ]);
    expect(sum(res)).toBe(1000);
  });

  test('largest remainder decides who gets the extra paisa', () => {
    // 101 paise at 50/50 -> 50.5 each; first user wins the tie
    const res = splitPercentage(101, [
      { user: 'a', percentage: 50 },
      { user: 'b', percentage: 50 },
    ]);
    expect(amounts(res)).toEqual([51, 50]);
  });

  test('rejects percentages not totalling 100', () => {
    expect(() =>
      splitPercentage(1000, [
        { user: 'a', percentage: 60 },
        { user: 'b', percentage: 30 },
      ])
    ).toThrow('add up to 100');
  });

  test('rejects more than 2 decimals and negatives', () => {
    expect(() => splitPercentage(1000, [{ user: 'a', percentage: 33.333 }, { user: 'b', percentage: 66.667 }])).toThrow('2 decimal');
    expect(() => splitPercentage(1000, [{ user: 'a', percentage: -10 }, { user: 'b', percentage: 110 }])).toThrow('non-negative');
  });
});

describe('buildSplits', () => {
  test('routes to the right split type', () => {
    expect(amounts(buildSplits('equal', 600, ['a', 'b']))).toEqual([300, 300]);
  });

  test('rejects an unknown split type', () => {
    expect(() => buildSplits('shares', 100, ['a'])).toThrow('Invalid split type');
  });
});