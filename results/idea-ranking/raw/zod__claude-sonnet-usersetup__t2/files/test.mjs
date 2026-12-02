import assert from "node:assert/strict";
import { parseUser } from "./solution.mjs";

const valid = parseUser({ email: "<email>", age: 20 });
assert.equal(valid.ok, true);
assert.deepEqual(valid.user, { email: "<email>", age: 20, tags: [] });

const validWithTags = parseUser({ email: "<email>", age: 20, tags: ["x", "y"] });
assert.equal(validWithTags.ok, true);
assert.deepEqual(validWithTags.user.tags, ["x", "y"]);

const invalid = parseUser({ email: "not-an-email", age: 5, tags: ["ok", 1] });
assert.equal(invalid.ok, false);
console.log(invalid.errors);
assert.equal(typeof invalid.errors.email, "string");
assert.equal(typeof invalid.errors.age, "string");
assert.equal(typeof invalid.errors.tags, "string");

const missing = parseUser({});
assert.equal(missing.ok, false);
console.log(missing.errors);
assert.equal(typeof missing.errors.email, "string");
assert.equal(typeof missing.errors.age, "string");

console.log("All tests passed");
