/** Integer kopeck math. Never use binary floats for money. */

const MONEY_RE = /^(-?)(\d+)(?:[.,](\d{1,2}))?$/;

export function toKopecks(value) {
  if (value == null || value === '') {
    throw new Error('Некорректная сумма');
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Некорректная сумма');
    const scaled = value * 100;
    const rounded = Math.round(scaled);
    if (Math.abs(scaled - rounded) > 1e-6) {
      throw new Error('Некорректная сумма');
    }
    return rounded;
  }
  const raw = String(value).trim();
  const match = raw.match(MONEY_RE);
  if (!match) throw new Error('Некорректная сумма');
  const sign = match[1] === '-' ? -1 : 1;
  const rubles = Number(match[2]);
  const frac = (match[3] || '').padEnd(2, '0');
  return sign * (rubles * 100 + Number(frac));
}

export function kopecksToYooAmount(kopecks) {
  const n = Number(kopecks);
  if (!Number.isInteger(n)) throw new Error('Некорректная сумма');
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const rubles = Math.trunc(abs / 100);
  const rest = abs % 100;
  return `${sign}${rubles}.${String(rest).padStart(2, '0')}`;
}

export function kopecksToRublesNumber(kopecks) {
  const n = Number(kopecks);
  if (!Number.isInteger(n)) throw new Error('Некорректная сумма');
  return n / 100;
}

export function rublesIntFromKopecks(kopecks) {
  const n = Number(kopecks);
  if (!Number.isInteger(n) || n % 100 !== 0) {
    throw new Error('Сумма должна быть в целых рублях');
  }
  return n / 100;
}

export function hourlySliceKopecks(pricePerHourRubles, minutes) {
  const rate = toKopecks(pricePerHourRubles);
  const mins = Number(minutes);
  if (!Number.isInteger(mins) || mins <= 0) throw new Error('Некорректная длительность');
  const product = rate * mins;
  if (product % 60 !== 0) {
    throw new Error('Тариф не делится на выбранный интервал без остатка');
  }
  return product / 60;
}
