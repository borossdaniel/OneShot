import assert from "node:assert/strict";
import { isValidIban, isValidBsn, toSlug, parseDuration } from "./solution.mjs";

// IBAN
assert.equal(isValidIban("NL91ABNA0417164300"), true);
assert.equal(isValidIban("NL91ABNA0417164301"), false);
assert.equal(isValidIban("DE89370400440532013000"), true);
assert.equal(isValidIban("not-an-iban"), false);

// BSN (11-proef) — 111222333 is a commonly used valid test BSN
assert.equal(isValidBsn("111222333"), true);
assert.equal(isValidBsn("123456789"), false);
assert.equal(isValidBsn("111222334"), false);

// Slug
assert.equal(toSlug("Crème Brûlée à Paris"), "creme-brulee-a-paris");
assert.equal(toSlug("Hello, World!"), "hello-world");

// Duration
assert.equal(parseDuration("1h30m"), 90 * 60 * 1000);
assert.equal(parseDuration("90s"), 90 * 1000);
assert.equal(parseDuration("2 days"), 2 * 24 * 60 * 60 * 1000);

console.log("All checks passed.");
