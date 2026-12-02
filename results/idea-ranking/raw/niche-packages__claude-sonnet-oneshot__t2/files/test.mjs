import { isValidIban, isValidBsn, toSlug, parseDuration } from './solution.mjs';
import assert from 'node:assert';

// IBAN
assert.strictEqual(isValidIban('NL91ABNA0417164300'), true);
assert.strictEqual(isValidIban('NL91ABNA0417164301'), false);
assert.strictEqual(isValidIban('not an iban'), false);
assert.strictEqual(isValidIban('BE68539007547034'), true);

// BSN
assert.strictEqual(isValidBsn('111222333'), true);
assert.strictEqual(isValidBsn('123456789'), false);
assert.strictEqual(isValidBsn('111222334'), false);

// Slug
assert.strictEqual(toSlug('Crème Brûlée à Paris'), 'creme-brulee-a-paris');
assert.strictEqual(toSlug('Hello, World!'), 'hello-world');

// Duration
assert.strictEqual(parseDuration('1h30m'), 90 * 60 * 1000);
assert.strictEqual(parseDuration('90s'), 90 * 1000);
assert.strictEqual(parseDuration('2 days'), 2 * 24 * 60 * 60 * 1000);

console.log('All assertions passed.');
