import assert from "node:assert/strict";
import { isValidIban, isValidBsn, toSlug, parseDuration } from "./solution.mjs";

// isValidIban
assert.equal(isValidIban("NL91ABNA0417164300"), true, "valid NL IBAN");
assert.equal(isValidIban("GB29NWBK60161331926819"), true, "valid GB IBAN");
assert.equal(isValidIban("NL91ABNA0417164301"), false, "invalid checksum");
assert.equal(isValidIban("not an iban"), false, "garbage input");

// isValidBsn
assert.equal(isValidBsn("111222333"), true, "known valid test BSN");
assert.equal(isValidBsn("123456782"), true, "another valid BSN");
assert.equal(isValidBsn("123456789"), false, "invalid BSN checksum");
assert.equal(isValidBsn("12345678"), false, "invalid 8-digit BSN");
assert.equal(isValidBsn("not-a-bsn"), false, "garbage input");

// toSlug
assert.equal(toSlug("Crème Brûlée à Paris"), "creme-brulee-a-paris", "accents transliterated");
assert.equal(toSlug("Hello World!"), "hello-world", "basic slug");

// parseDuration
assert.equal(parseDuration("90s"), 90000, "seconds");
assert.equal(parseDuration("1h30m"), 90 * 60 * 1000, "combined h+m");
assert.equal(parseDuration("2 days"), 2 * 24 * 60 * 60 * 1000, "days with space");

console.log("All assertions passed.");
