// Look up packages and today's facts before writing code. Needs QURREN_API_KEY (3 calls).
// Run from sdk/js: QURREN_API_KEY=qk_live_… node examples/package-and-facts.ts
import { Qurren, QurrenError } from "../src/index.ts";

const qurren = new Qurren();
try {
  for (const [name, ecosystem] of [["@supabase/supabase-js", "npm"], ["pydantic", "pypi"]] as const) {
    const p = await qurren.package(name, { ecosystem });
    console.log(p.exists ? `${p.package}: ${p.install} (risk ${p.risk})` : `${p.package} does not exist on ${p.ecosystem}`);
    for (const note of p.agentNotes) console.log(`  - ${note}`);
  }
  const facts = await qurren.facts("models");
  for (const [provider, m] of Object.entries(facts.models ?? {})) console.log(`${provider}: ${m.newest.join(", ")}`);
  console.log(`Free calls left: ${qurren.lastCall?.freeCallsLeft ?? "?"}`);
} catch (e) {
  if (e instanceof QurrenError) console.error(`Qurren ${e.status} ${e.code}: ${e.message}`);
  else throw e;
  process.exitCode = 1;
}
