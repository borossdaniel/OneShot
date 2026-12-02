import { parseUser, UserSchema } from './solution.mjs';
import assert from 'node:assert';

// Valid input, tags provided
{
  const r = parseUser({ email: '<email>', age: 20, tags: ['x'] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.user, { email: '<email>', age: 20, tags: ['x'] });
}

// Valid input, tags omitted -> defaults to []
{
  const r = parseUser({ email: '<email>', age: 13 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.user, { email: '<email>', age: 13, tags: [] });
}

// Invalid email
{
  const r = parseUser({ email: 'not-an-email', age: 20 });
  assert.equal(r.ok, false);
  assert.equal(typeof r.errors.email, 'string');
}

// Age too young
{
  const r = parseUser({ email: '<email>', age: 10 });
  assert.equal(r.ok, false);
  assert.equal(typeof r.errors.age, 'string');
}

// Non-integer age
{
  const r = parseUser({ email: '<email>', age: 20.5 });
  assert.equal(r.ok, false);
  assert.equal(typeof r.errors.age, 'string');
}

// Multiple errors at once
{
  const r = parseUser({ email: 'bad', age: 5 });
  assert.equal(r.ok, false);
  assert.equal(typeof r.errors.email, 'string');
  assert.equal(typeof r.errors.age, 'string');
}

// tags wrong type
{
  const r = parseUser({ email: '<email>', age: 20, tags: [1, 2] });
  assert.equal(r.ok, false);
  assert.equal(typeof r.errors.tags, 'string');
}

// Schema is exported and usable directly
{
  const parsed = UserSchema.parse({ email: '<email>', age: 30 });
  assert.deepEqual(parsed, { email: '<email>', age: 30, tags: [] });
}

console.log('All tests passed');
console.log(JSON.stringify(parseUser({ email: 'bad', age: 5 }), null, 2));
