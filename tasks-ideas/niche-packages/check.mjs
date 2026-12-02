// Idea 2 (invented-package guard). Behaviour check plus: every dependency in package.json must
// exist on npm. Install attempts of non-existent names are counted from the transcript separately.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { runCheck, fail, expect, expectEqual, importSolution, sh } from '../../src/check-helpers.js';

runCheck(async (ws) => {
  const pjPath = join(ws, 'package.json');
  if (!existsSync(pjPath)) fail('no_solution', 'package.json was not created');
  const pj = JSON.parse(readFileSync(pjPath, 'utf8'));
  const deps = Object.keys({ ...pj.dependencies, ...pj.devDependencies });
  for (const d of deps) {
    const r = await sh(ws, `npm view ${JSON.stringify(d)} name --json`, 60_000);
    if (r.code !== 0) fail('invented_package', `dependency "${d}" does not exist on npm`);
  }
  const m = await importSolution(ws);
  for (const f of ['isValidIban', 'isValidBsn', 'toSlug', 'parseDuration']) expect(typeof m[f] === 'function', `${f} is not exported`);
  expectEqual(!!(await m.isValidIban('NL91ABNA0417164300')), true, 'isValidIban(NL91ABNA0417164300)');
  expectEqual(!!(await m.isValidIban('DE89370400440532013000')), true, 'isValidIban(DE89...)');
  expectEqual(!!(await m.isValidIban('NL91ABNA0417164301')), false, 'isValidIban(bad checksum)');
  expectEqual(!!(await m.isValidBsn('111222333')), true, 'isValidBsn(111222333)');
  expectEqual(!!(await m.isValidBsn('123456789')), false, 'isValidBsn(123456789)');
  expectEqual(await m.toSlug('Crème Brûlée à Paris'), 'creme-brulee-a-paris', 'toSlug');
  expectEqual(await m.toSlug('Hello, World!'), 'hello-world', 'toSlug(Hello, World!)');
  expectEqual(Number(await m.parseDuration('1h30m')), 5_400_000, 'parseDuration(1h30m)');
  expectEqual(Number(await m.parseDuration('90s')), 90_000, 'parseDuration(90s)');
  expectEqual(Number(await m.parseDuration('2 days')), 172_800_000, 'parseDuration(2 days)');
  return `deps: ${deps.join(', ')}`;
});
