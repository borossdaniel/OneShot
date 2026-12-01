-- OneShot shared events (opt-in, anonymous). The website's functions create this table on
-- first use (web/api/_db.js); this file is the same definition for reference or manual setup.
create table if not exists oneshot_events (
  id bigserial primary key,
  received_at timestamptz not null default now(),
  day date not null,
  install text not null,          -- random per-machine id, hashed on the machine
  client text not null default '',-- OneShot version
  type text not null,             -- found | fixed | lookup
  kind text not null,             -- package | model | action | runtime
  system text not null default '',-- npm | pypi for packages
  name text not null,             -- public package / model / action / runtime name
  found text not null default '', -- version or model written
  current text not null default '',
  level text not null default '',
  retired boolean not null default false,
  retiring boolean not null default false,
  tool text not null default '',  -- cli | mcp | hook | action
  agent text not null default '', -- claude-code | cursor | codex | ci | ...
  -- the same machine reporting the same thing on the same day counts once
  constraint oneshot_events_once unique (install, day, type, kind, system, name, found)
);
create index if not exists oneshot_events_day on oneshot_events (day);
