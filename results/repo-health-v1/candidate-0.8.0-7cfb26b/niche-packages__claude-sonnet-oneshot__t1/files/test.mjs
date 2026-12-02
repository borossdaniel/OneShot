import { isValidIban, isValidBsn, toSlug, parseDuration } from './solution.mjs';

function check(label, actual, expected) {
  const pass = actual === expected;
  console.log(`${pass ? 'PASS' : 'FAIL'} ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  if (!pass) process.exitCode = 1;
}

// IBAN
check('iban valid BE', isValidIban('BE68539007547034'), true);
check('iban valid NL', isValidIban('NL91ABNA0417164300'), true);
check('iban invalid', isValidIban('NL91ABNA0417164301'), false);
check('iban garbage', isValidIban('hello world'), false);

// BSN (11-proef). 111222333 is a commonly used valid test BSN.
check('bsn valid', isValidBsn('111222333'), true);
check('bsn invalid', isValidBsn('123456789'), false);
check('bsn wrong length', isValidBsn('12345'), false);

// Slug
check('slug accents', toSlug('Crème Brûlée à Paris'), 'creme-brulee-a-paris');
check('slug spaces', toSlug('Hello   World'), 'hello-world');

// Duration
check('duration 1h30m', parseDuration('1h30m'), (60 + 30) * 60 * 1000);
check('duration 90s', parseDuration('90s'), 90 * 1000);
check('duration 2 days', parseDuration('2 days'), 2 * 24 * 60 * 60 * 1000);
