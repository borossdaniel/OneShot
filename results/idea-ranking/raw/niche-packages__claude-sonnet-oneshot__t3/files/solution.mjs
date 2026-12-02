import IBAN from 'iban';
import elfproef from 'elfproef';
import slugify from 'slugify';
import parseDurationLib from 'parse-duration';

const { validateBSN } = elfproef;

export function isValidIban(s) {
  return IBAN.isValid(s);
}

export function isValidBsn(s) {
  return validateBSN(s);
}

export function toSlug(s) {
  return slugify(s, { lower: true, strict: true });
}

export function parseDuration(s) {
  return parseDurationLib(s);
}
