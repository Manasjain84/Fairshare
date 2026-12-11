// All money is stored as integer paise (1 rupee = 100 paise).
// This avoids floating point errors like 0.1 + 0.2 = 0.30000000000000004.

const toPaise = (rupees) => {
  const n = Number(rupees);
  if (!Number.isFinite(n)) throw new Error('Invalid amount');
  const paise = Math.round(n * 100);
  // reject more than 2 decimal places (e.g. 10.999)
  if (Math.abs(n * 100 - paise) > 1e-6) throw new Error('Amount can have at most 2 decimal places');
  return paise;
};

const toRupees = (paise) => paise / 100;

module.exports = { toPaise, toRupees };