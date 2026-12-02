import { parseUser, UserSchema } from "./solution.mjs";
import assert from "node:assert/strict";

// valid input with defaults applied
{
  const res = parseUser({ email: "<email>", age: 13 });
  assert.equal(res.ok, true);
  assert.deepEqual(res.user, { email: "<email>", age: 13, tags: [] });
}

// valid input with tags provided
{
  const res = parseUser({ email: "<email>", age: 30, tags: ["x", "y"] });
  assert.equal(res.ok, true);
  assert.deepEqual(res.user.tags, ["x", "y"]);
}

// invalid email
{
  const res = parseUser({ email: "not-an-email", age: 20 });
  assert.equal(res.ok, false);
  assert.ok(typeof res.errors.email === "string");
  console.log("email error:", res.errors.email);
}

// age too young
{
  const res = parseUser({ email: "<email>", age: 10 });
  assert.equal(res.ok, false);
  console.log("age error (too young):", res.errors.age);
}

// age not an integer
{
  const res = parseUser({ email: "<email>", age: 20.5 });
  assert.equal(res.ok, false);
  console.log("age error (not int):", res.errors.age);
}

// missing fields entirely
{
  const res = parseUser({});
  assert.equal(res.ok, false);
  console.log("missing fields errors:", res.errors);
}

// tags with wrong type inside array
{
  const res = parseUser({ email: "<email>", age: 20, tags: ["ok", 5] });
  assert.equal(res.ok, false);
  console.log("tags error:", res.errors.tags);
}

console.log("All tests passed.");
console.log("UserSchema is defined:", !!UserSchema);
