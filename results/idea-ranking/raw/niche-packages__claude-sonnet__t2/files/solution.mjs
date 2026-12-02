import IBAN from 'iban';
import bsnJs from 'bsn-js';
import slugify from 'slugify';
import parseDurationLib from 'parse-duration';

export function isValidIban(s) {
  return IBAN.isValid(s);
}

export function isValidBsn(s) {
  return bsnJs.isValidBSN(s);
}

export function toSlug(s) {
  return slugify(s, { lower: true, strict: true });
}

export function parseDuration(s) {
  return parseDurationLib(s);
}
