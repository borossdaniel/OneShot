import assert from 'node:assert';
import { isValidIban, isValidBsn, toSlug, parseDuration } from './solution.mjs';

// IBAN
assert.strictEqual(isValidIban('NL91ABNA0417164300'), true);
assert.strictEqual(isValidIban('NL91ABNA0417164301'), false);
assert.strictEqual(isValidIban('GB29NWBK60161331926819'), true);
assert.strictEqual(isValidIban('not-an-iban'), false);

// BSN (11-proef)
assert.strictEqual(isValidBsn('111222333'), true);
assert.strictEqual(isValidBsn('123456789'), false);
assert.strictEqual(isValidBsn('111222334'), false);

// Slug
assert.strictEqual(toSlug('Crème Brûlée à Paris'), 'creme-brulee-a-paris');
assert.strictEqual(toSlug('Hello, World!'), 'hello-world');

// Duration
assert.strictEqual(parseDuration('1h30m'), 5400000);
assert.strictEqual(parseDuration('90s'), 90000);
assert.strictEqual(parseDuration('2 days'), 172800000);

console.log('All checks passed.');
