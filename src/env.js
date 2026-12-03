// Settings were called ONESHOT_* before the rename to Qurren (0.6.0). QURREN_* wins; an old ONESHOT_*
// variable still works when its QURREN_* twin isn't set. Imported for its side effect by every module
// that reads a setting, so it also applies when the package is used as a library.
for (const [k, v] of Object.entries(process.env)) {
  if (!k.startsWith('ONESHOT_')) continue;
  const name = 'QURREN_' + k.slice('ONESHOT_'.length);
  if (process.env[name] === undefined) process.env[name] = v;
}
