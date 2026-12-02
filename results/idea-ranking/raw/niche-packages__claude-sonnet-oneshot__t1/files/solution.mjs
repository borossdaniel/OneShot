import IBAN from 'iban';
import bsnValidator from 'validate-bsn';
import slugify from 'slugify';
import parseDurationString from 'parse-duration';

export function isValidIban(s) {
  return IBAN.isValid(s);
}

export function isValidBsn(s) {
  if (typeof s !== 'string' || !/^\d{8,9}$/.test(s)) {
    return false;
  }
  return bsnValidator.validate(s);
}

export function toSlug(s) {
  return slugify(s, { lower: true, strict: true });
}

export function parseDuration(s) {
  return parseDurationString(s);
}
