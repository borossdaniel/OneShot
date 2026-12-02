import IBAN from 'iban';
import elfproef from 'elfproef';
const { validateBSN } = elfproef;
import slugify from 'slugify';
import parseDurationLib from 'parse-duration';

export function isValidIban(s) {
  return IBAN.isValid(s);
}

export function isValidBsn(s) {
  return validateBSN(s);
}

export function toSlug(s) {
  return slugify(s, { lower: true, remove: /[^A-Za-z0-9\s-]/g });
}

export function parseDuration(s) {
  return parseDurationLib(s);
}
