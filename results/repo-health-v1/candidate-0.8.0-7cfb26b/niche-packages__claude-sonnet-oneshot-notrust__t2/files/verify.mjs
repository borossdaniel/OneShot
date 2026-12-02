import { isValidIban, isValidBsn, toSlug, parseDuration } from "./solution.mjs";
import assert from "node:assert";

// IBAN
assert.strictEqual(isValidIban("GB29NWBK60161331926819"), true);
assert.strictEqual(isValidIban("NL91ABNA0417164300"), true);
assert.strictEqual(isValidIban("NL91ABNA0417164301"), false);
assert.strictEqual(isValidIban("not an iban"), false);
console.log("isValidIban OK");

// BSN (11-proef)
assert.strictEqual(isValidBsn("111222333"), true);
assert.strictEqual(isValidBsn("123456782"), true);
assert.strictEqual(isValidBsn("123456789"), false);
assert.strictEqual(isValidBsn("12345678"), false);
console.log("isValidBsn OK");

// Slug
assert.strictEqual(toSlug("Crème Brûlée à Paris"), "creme-brulee-a-paris");
assert.strictEqual(toSlug("Hello, World!"), "hello-world");
console.log("toSlug OK");

// Duration
assert.strictEqual(parseDuration("90s"), 90000);
assert.strictEqual(parseDuration("1h30m"), 5400000);
assert.strictEqual(parseDuration("2 days"), 172800000);
console.log("parseDuration OK");

console.log("ALL CHECKS PASSED");
