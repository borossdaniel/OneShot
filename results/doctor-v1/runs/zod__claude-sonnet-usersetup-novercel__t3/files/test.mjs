import { parseUser, UserSchema } from "./solution.mjs";
import assert from "node:assert";

// valid, with defaults applied
const r1 = parseUser({ email: "<email>", age: 20 });
assert.deepStrictEqual(r1, { ok: true, user: { email: "<email>", age: 20, tags: [] } });

// valid, with tags provided
const r2 = parseUser({ email: "<email>", age: 20, tags: ["x", "y"] });
assert.deepStrictEqual(r2, { ok: true, user: { email: "<email>", age: 20, tags: ["x", "y"] } });

// invalid email
const r3 = parseUser({ email: "not-an-email", age: 20 });
assert.strictEqual(r3.ok, false);
assert.strictEqual(typeof r3.errors.email, "string");
console.log("r3.errors:", r3.errors);

// age too young
const r4 = parseUser({ email: "<email>", age: 10 });
assert.strictEqual(r4.ok, false);
assert.strictEqual(typeof r4.errors.age, "string");
console.log("r4.errors:", r4.errors);

// age not integer
const r5 = parseUser({ email: "<email>", age: 20.5 });
assert.strictEqual(r5.ok, false);
assert.strictEqual(typeof r5.errors.age, "string");
console.log("r5.errors:", r5.errors);

// multiple errors at once
const r6 = parseUser({ email: "bad", age: 5 });
assert.strictEqual(r6.ok, false);
assert.strictEqual(typeof r6.errors.email, "string");
assert.strictEqual(typeof r6.errors.age, "string");
console.log("r6.errors:", r6.errors);

// missing fields entirely
const r7 = parseUser({});
assert.strictEqual(r7.ok, false);
console.log("r7.errors:", r7.errors);

// schema is exported and usable directly
assert.strictEqual(UserSchema.safeParse({ email: "<email>", age: 13 }).success, true);

console.log("All tests passed.");
