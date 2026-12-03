// Turns shared events into the public numbers on qurren.com/data. A value only appears
// once it was reported from at least MIN_INSTALLS different machines, so one machine (or one
// person spamming) can't put anything on the page.
export const MIN_INSTALLS = () => Number((process.env.QURREN_MIN_INSTALLS || process.env.ONESHOT_MIN_INSTALLS) || 3);

export function aggregate(rows, { now = Date.now(), coverage = null } = {}) {
  const weekAgo = new Date(now - 7 * 864e5).toISOString().slice(0, 10);
  const installs = new Set(rows.map((r) => r.install));
  const found = rows.filter((r) => r.type === 'found');
  const fixed = rows.filter((r) => r.type === 'fixed');
  const lookups = rows.filter((r) => r.type === 'lookup');
  const week = (list) => list.filter((r) => r.day >= weekAgo).length;
  const relDate = new Map((coverage?.rows || []).map((c) => [`${c.s === 'p' ? 'pypi' : 'npm'}|${c.n}`, c.d]));

  // Per value (a package, model, action or runtime): how many machines saw an outdated version,
  // the version agents wrote most, how many fixed it after Qurren flagged it.
  const items = new Map();
  for (const r of [...found, ...fixed]) {
    const k = `${r.kind}|${r.system}|${r.name}`;
    const it = items.get(k) || { kind: r.kind, system: r.system || undefined, name: r.name, current: r.current, foundBy: new Set(), fixedBy: new Set(), wrote: {}, retired: false };
    if (r.type === 'found') {
      it.foundBy.add(r.install);
      it.wrote[r.found] = (it.wrote[r.found] || 0) + 1;
    } else it.fixedBy.add(r.install);
    if (r.retired || r.retiring) it.retired = true;
    if (r.current) it.current = r.current;
    items.set(k, it);
  }
  const min = MIN_INSTALLS();
  const list = [...items.values()]
    .filter((it) => it.foundBy.size >= min)
    .map((it) => {
      const wrote = Object.entries(it.wrote).sort((a, b) => b[1] - a[1]);
      const since = it.kind === 'package' ? relDate.get(`${it.system}|${it.name}`) : null;
      return {
        kind: it.kind, system: it.system, name: it.name, current: it.current, retired: it.retired || undefined,
        machines: it.foundBy.size, fixedOn: it.fixedBy.size, wroteMost: wrote[0]?.[0], wrote: Object.fromEntries(wrote.slice(0, 5)),
        currentSince: since || undefined, daysSinceCurrent: since ? Math.round((now - Date.parse(since)) / 864e5) : undefined,
      };
    })
    .sort((a, b) => b.machines - a.machines || a.name.localeCompare(b.name));

  // Per agent: does it use Qurren's tools, follow the advice, hit errors? (cross-agent testing we can't run ourselves)
  const agents = {};
  for (const r of rows) {
    const a = (agents[r.agent] ||= { machines: new Set(), found: 0, fixed: 0, followed: 0, lookups: 0, errors: 0, calls: {} });
    a.machines.add(r.install);
    if (r.type === 'found') a.found += 1;
    if (r.type === 'fixed') a.fixed += 1;
    if (r.type === 'followed') a.followed += 1;
    if (r.type === 'lookup') a.lookups += 1;
    if (r.type === 'error') a.errors += 1;
    if (r.type === 'call') a.calls[r.name] = (a.calls[r.name] || 0) + 1;
  }
  const lookedUp = {};
  for (const r of lookups) lookedUp[r.name] = (lookedUp[r.name] || 0) + 1;

  return {
    generatedAt: new Date(now).toISOString(),
    minMachines: min,
    totals: {
      machines: installs.size,
      found: found.length,
      fixed: fixed.length,
      retiredCaught: found.filter((r) => r.retired || r.retiring).length,
      lookups: lookups.length,
      followed: rows.filter((r) => r.type === 'followed').length,
      foundThisWeek: week(found),
      fixedThisWeek: week(fixed),
    },
    items: list.slice(0, 200),
    agents: Object.entries(agents)
      .filter(([, a]) => a.machines.size >= min)
      .map(([agent, a]) => ({ agent, machines: a.machines.size, found: a.found, fixed: a.fixed, followed: a.followed, lookups: a.lookups, followedRate: a.lookups ? Math.round((100 * a.followed) / a.lookups) : undefined, errors: a.errors, toolDays: a.calls }))
      .sort((a, b) => b.machines - a.machines),
    lookedUp: Object.entries(lookedUp).sort((a, b) => b[1] - a[1]).slice(0, 25),
  };
}

const CSV_COLS = ['day', 'install', 'client', 'type', 'kind', 'system', 'name', 'found', 'current', 'level', 'retired', 'retiring', 'tool', 'agent'];
export function toCsv(rows) {
  const q = (v) => (/[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''));
  return [CSV_COLS.join(','), ...rows.map((r) => CSV_COLS.map((c) => q(r[c])).join(','))].join('\n') + '\n';
}
