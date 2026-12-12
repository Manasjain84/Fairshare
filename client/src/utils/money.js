// The API works in integer paise; these convert at the edges only.
export const formatPaise = (paise) =>
  `${paise < 0 ? '-' : ''}₹${(Math.abs(paise) / 100).toFixed(2)}`;

// "450" or "450.5" or "450.50" -> paise integer; anything else -> null
export const rupeesToPaise = (value) => {
  const s = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [rupees, decimals = ''] = s.split('.');
  return Number(rupees) * 100 + Number(decimals.padEnd(2, '0'));
};