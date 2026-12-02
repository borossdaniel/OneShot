import { parseUser, UserSchema } from "./solution.mjs";
import assert from "node:assert";

// valid, with defaults applied
{
  const r = parseUser({ email: "<email>", age: 20 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.user, { email: "<email>", age: 20, tags: [] });
}

// valid, with tags provided
{
  const r = parseUser({ email: "<email>", age: 20, tags: ["x", "y"] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.user.tags, ["x", "y"]);
}

// invalid email
{
  const r = parseUser({ email: "not-an-email", age: 20 });
  assert.equal(r.ok, false);
  assert.equal(typeof r.errors.email, "string");
  console.log("email error:", r.errors.email);
}

// age too young
{
  const r = parseUser({ email: "<email>", age: 10 });
  assert.equal(r.ok, false);
  assert.equal(typeof r.errors.age, "string");
  console.log("age error:", r.errors.age);
}

// age not integer
{
  const r = parseUser({ email: "<email>", age: 20.5 });
  assert.equal(r.ok, false);
  console.log("age float error:", r.errors.age);
}

// missing fields
{
  const r = parseUser({});
  assert.equal(r.ok, false);
  console.log("missing fields errors:", r.errors);
}

// tags with wrong type
{
  const r = parseUser({ email: "<email>", age: 20, tags: [1, 2] });
  assert.equal(r.ok, false);
  console.log("tags error:", r.errors.tags);
}

console.log("ALL TESTS PASSED");
