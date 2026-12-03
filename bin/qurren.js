#!/usr/bin/env node
import '../src/env.js';
import { main } from '../src/cli.js';

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    console.error(`qurren: ${err.message}`);
    process.exit(2);
  },
);
