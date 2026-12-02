import { parseUser } from "./solution.mjs";
import assert from "node:assert";

// valid, with tags
let r = parseUser({ email: "<email>", age: 20, tags: ["x", "y"] });
assert.deepStrictEqual(r, { ok: true, user: { email: "<email>", age: 20, tags: ["x", "y"] } });

// valid, tags defaulted
r = parseUser({ email: "<email>", age: 13 });
assert.deepStrictEqual(r, { ok: true, user: { email: "<email>", age: 13, tags: [] } });

// invalid email
r = parseUser({ email: "not-an-email", age: 20 });
assert.strictEqual(r.ok, false);
assert.ok(typeof r.errors.email === "string");
console.log("invalid email errors:", r.errors);

// age too young
r = parseUser({ email: "<email>", age: 10 });
assert.strictEqual(r.ok, false);
assert.ok(typeof r.errors.age === "string");
console.log("age too young errors:", r.errors);

// age not integer
r = parseUser({ email: "<email>", age: 15.5 });
assert.strictEqual(r.ok, false);
console.log("non-integer age errors:", r.errors);

// tags wrong type
r = parseUser({ email: "<email>", age: 20, tags: ["ok", 5] });
assert.strictEqual(r.ok, false);
console.log("bad tags errors:", r.errors);

// missing fields
r = parseUser({});
assert.strictEqual(r.ok, false);
console.log("missing fields errors:", r.errors);

console.log("ALL TESTS PASSED");
