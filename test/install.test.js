import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { installWikiAssets } from '../src/install.js';

test('installWikiAssets copies the wiki skill and creates a marked AGENTS block', () => {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'codex-wiki-install-'));
  const codexHome = path.join(tempRoot, 'codex-home');
  const projectRoot = path.join(tempRoot, 'project');
  mkdirSync(codexHome, { recursive: true });
  mkdirSync(projectRoot, { recursive: true });

  installWikiAssets({ codexHome, projectRoot });

  const skill = readFileSync(path.join(codexHome, 'skills', 'wiki', 'SKILL.md'), 'utf8');
  const agents = readFileSync(path.join(projectRoot, 'AGENTS.md'), 'utf8');

  assert.match(skill, /name:\s*wiki/);
  assert.match(agents, /codex-wiki:start/);
  assert.match(agents, /prefer `\$wiki`/i);
  assert.match(agents, /codex-wiki:end/);
});

test('installWikiAssets updates the marked AGENTS block without duplicating it', () => {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'codex-wiki-install-idempotent-'));
  const codexHome = path.join(tempRoot, 'codex-home');
  const projectRoot = path.join(tempRoot, 'project');
  mkdirSync(codexHome, { recursive: true });
  mkdirSync(projectRoot, { recursive: true });

  writeFileSync(path.join(projectRoot, 'AGENTS.md'), '# Local Instructions\n\nKeep this line.\n', 'utf8');

  installWikiAssets({ codexHome, projectRoot });
  installWikiAssets({ codexHome, projectRoot });

  const agents = readFileSync(path.join(projectRoot, 'AGENTS.md'), 'utf8');
  const matches = agents.match(/codex-wiki:start/g) ?? [];

  assert.equal(matches.length, 1);
  assert.match(agents, /# Local Instructions/);
  assert.match(agents, /Keep this line\./);
});
