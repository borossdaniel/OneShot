import { isValidIBAN } from 'ibantools';
import { isValidBSN } from 'bsn-js';
import slugify from 'slugify';
import parseDurationLib from 'parse-duration';

export function isValidIban(s) {
  return isValidIBAN(s);
}

export function isValidBsn(s) {
  return isValidBSN(s);
}

export function toSlug(s) {
  return slugify(s, { lower: true });
}

export function parseDuration(s) {
  return parseDurationLib(s);
}
