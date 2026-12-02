import { isValidIban, isValidBsn, toSlug, parseDuration } from "./solution.mjs";
import assert from "node:assert/strict";

// IBAN
assert.equal(isValidIban("NL91ABNA0417164300"), true);
assert.equal(isValidIban("GB29NWBK60161331926819"), true);
assert.equal(isValidIban("NL91ABNA0417164301"), false);
assert.equal(isValidIban("not an iban"), false);

// BSN (11-proef)
assert.equal(isValidBsn("111222333"), true);
assert.equal(isValidBsn("123456782"), true);
assert.equal(isValidBsn("123456789"), false);
assert.equal(isValidBsn("000000000"), false);

// Slug
assert.equal(toSlug("Crème Brûlée à Paris"), "creme-brulee-a-paris");
assert.equal(toSlug("Hello, World!"), "hello-world");

// Duration
assert.equal(parseDuration("1h30m"), 90 * 60 * 1000);
assert.equal(parseDuration("90s"), 90 * 1000);
assert.equal(parseDuration("2 days"), 2 * 24 * 60 * 60 * 1000);

console.log("All checks passed.");
