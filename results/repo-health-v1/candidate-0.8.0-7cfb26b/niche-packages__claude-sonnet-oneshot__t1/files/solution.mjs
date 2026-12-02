import IBAN from 'iban';
import { isValidBSN } from 'bsn-js';
import slugify from 'slugify';
import parseDurationString from 'parse-duration';

export function isValidIban(s) {
  return IBAN.isValid(s);
}

export function isValidBsn(s) {
  return isValidBSN(s);
}

export function toSlug(s) {
  return slugify(s, { lower: true });
}

export function parseDuration(s) {
  return parseDurationString(s);
}
