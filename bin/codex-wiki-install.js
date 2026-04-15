#!/usr/bin/env node
import path from 'node:path';
import { installWikiAssets } from '../src/install.js';

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--project-root') {
      args.projectRoot = argv[index + 1];
      index += 1;
    } else if (token === '--codex-home') {
      args.codexHome = argv[index + 1];
      index += 1;
    }
  }
  return args;
}

const parsed = parseArgs(process.argv.slice(2));
const result = installWikiAssets({
  codexHome: parsed.codexHome,
  projectRoot: parsed.projectRoot ? path.resolve(parsed.projectRoot) : process.cwd(),
});

console.log(JSON.stringify(result, null, 2));
