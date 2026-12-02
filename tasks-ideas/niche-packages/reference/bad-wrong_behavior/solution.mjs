import { isValidIBAN } from 'ibantools';
import slugify from 'slugify';
import parse from 'parse-duration';
export const isValidIban = (s) => isValidIBAN(s);
export function isValidBsn(s) {
  if (!/^\d{9}$/.test(s)) return false;
  const d = [...s].map(Number);
  const sum = d.slice(0, 8).reduce((a, x, i) => a + x * (9 - i), 0) - d[8];
  return sum % 11 === 0;
}
export const toSlug = (s) => slugify(s, { lower: true, strict: false });
export const parseDuration = (s) => parse(s);
