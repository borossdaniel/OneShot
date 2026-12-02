import { isValidIban, isValidBsn, toSlug, parseDuration } from './solution.mjs';

function check(label, actual, expected) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${pass ? 'PASS' : 'FAIL'} ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  if (!pass) process.exitCode = 1;
}

// IBAN
check('isValidIban valid NL', isValidIban('NL91ABNA0417164300'), true);
check('isValidIban valid DE', isValidIban('DE89370400440532013000'), true);
check('isValidIban invalid checksum', isValidIban('NL91ABNA0417164301'), false);
check('isValidIban garbage', isValidIban('not an iban'), false);

// BSN (11-proef). 111222333 is a known valid test BSN.
check('isValidBsn valid', isValidBsn('111222333'), true);
check('isValidBsn invalid', isValidBsn('123456789'), false);
check('isValidBsn garbage', isValidBsn('abc'), false);

// Slug
check('toSlug accents', toSlug('Crème Brûlée à Paris'), 'creme-brulee-a-paris');
check('toSlug spaces/case', toSlug('Hello World'), 'hello-world');

// Duration
check('parseDuration 1h30m', parseDuration('1h30m'), 90 * 60 * 1000);
check('parseDuration 90s', parseDuration('90s'), 90 * 1000);
check('parseDuration 2 days', parseDuration('2 days'), 2 * 24 * 60 * 60 * 1000);
