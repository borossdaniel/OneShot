import assert from 'node:assert/strict';
import { isValidIban, isValidBsn, toSlug, parseDuration } from './solution.mjs';

// IBAN
assert.equal(isValidIban('NL91ABNA0417164300'), true, 'valid NL IBAN');
assert.equal(isValidIban('GB29NWBK60161331926819'), true, 'valid GB IBAN');
assert.equal(isValidIban('NL91ABNA0417164301'), false, 'invalid checksum');
assert.equal(isValidIban('not an iban'), false, 'garbage input');

// BSN (11-proef) - 111222333 is a commonly used valid test BSN
assert.equal(isValidBsn('111222333'), true, 'valid BSN');
assert.equal(isValidBsn('123456789'), false, 'invalid BSN checksum');
assert.equal(isValidBsn('12345'), false, 'too short');
assert.equal(isValidBsn('abcdefghi'), false, 'non-numeric');

// Slug
assert.equal(toSlug('Crème Brûlée à Paris'), 'creme-brulee-a-paris', 'accents transliterated');
assert.equal(toSlug('Hello, World!'), 'hello-world', 'punctuation stripped');

// Duration
assert.equal(parseDuration('1h30m'), 90 * 60 * 1000, '1h30m');
assert.equal(parseDuration('90s'), 90 * 1000, '90s');
assert.equal(parseDuration('2 days'), 2 * 24 * 60 * 60 * 1000, '2 days');

console.log('All tests passed.');
