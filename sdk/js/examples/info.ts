// Free, no key needed: what the API offers and what it costs.
// Run from sdk/js: node examples/info.ts
// (In your own project, import from "@qurren/sdk" instead of "../src/index.ts".)
import { Qurren } from "../src/index.ts";

const info = await new Qurren().info();
console.log(`${info.name}: ${info.freeCalls} free calls, then`);
for (const e of info.endpoints) console.log(`  ${e.method} ${e.path}  €${e.pricePerCallEur} per call`);
