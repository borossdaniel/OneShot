import { parseUser } from "./solution.mjs";

console.log(parseUser({ email: "<email>", age: 20 }));
console.log(parseUser({ email: "<email>", age: 20, tags: ["x", "y"] }));
console.log(parseUser({ email: "not-an-email", age: 10 }));
console.log(parseUser({ email: "<email>", age: 12.5, tags: ["x", 5] }));
