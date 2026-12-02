import { isValidIban, isValidBsn, toSlug, parseDuration } from './solution.mjs';
import assert from 'node:assert/strict';

// IBAN
assert.equal(isValidIban('NL91ABNA0417164300'), true, 'valid NL IBAN');
assert.equal(isValidIban('GB29NWBK60161331926819'), true, 'valid GB IBAN');
assert.equal(isValidIban('NL91ABNA0417164301'), false, 'invalid NL IBAN (bad checksum)');
assert.equal(isValidIban('not an iban'), false, 'garbage input');

// BSN (11-proef)
assert.equal(isValidBsn('111222333'), true, 'valid BSN');
assert.equal(isValidBsn('123456789'), false, 'invalid BSN');
assert.equal(isValidBsn('111222334'), false, 'invalid checksum');

// Slug
assert.equal(toSlug('Crème Brûlée à Paris'), 'creme-brulee-a-paris', 'accent transliteration');
assert.equal(toSlug('Hello World!'), 'hello-world', 'basic slug');

// Duration
assert.equal(parseDuration('90s'), 90000, '90s -> ms');
assert.equal(parseDuration('1h30m'), 5400000, '1h30m -> ms');
assert.equal(parseDuration('2 days'), 172800000, '2 days -> ms');

console.log('All checks passed.');
