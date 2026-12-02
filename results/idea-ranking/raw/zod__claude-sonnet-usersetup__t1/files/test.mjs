import assert from "node:assert/strict";
import { parseUser } from "./solution.mjs";

// valid input, tags provided
{
  const res = parseUser({ email: "<email>", age: 20, tags: ["x"] });
  assert.equal(res.ok, true);
  assert.deepEqual(res.user, { email: "<email>", age: 20, tags: ["x"] });
}

// valid input, tags omitted -> defaults to []
{
  const res = parseUser({ email: "<email>", age: 13 });
  assert.equal(res.ok, true);
  assert.deepEqual(res.user, { email: "<email>", age: 13, tags: [] });
}

// invalid email
{
  const res = parseUser({ email: "not-an-email", age: 20 });
  assert.equal(res.ok, false);
  assert.equal(typeof res.errors.email, "string");
}

// age too young
{
  const res = parseUser({ email: "<email>", age: 12 });
  assert.equal(res.ok, false);
  assert.equal(typeof res.errors.age, "string");
}

// age not an integer
{
  const res = parseUser({ email: "<email>", age: 20.5 });
  assert.equal(res.ok, false);
  assert.equal(typeof res.errors.age, "string");
}

// multiple invalid fields
{
  const res = parseUser({ email: "bad", age: 5, tags: "not-an-array" });
  assert.equal(res.ok, false);
  assert.equal(typeof res.errors.email, "string");
  assert.equal(typeof res.errors.age, "string");
  assert.equal(typeof res.errors.tags, "string");
}

console.log("all tests passed");
console.log(parseUser({ email: "<email>", age: 20 }));
console.log(parseUser({ email: "bad", age: 5, tags: "x" }));
