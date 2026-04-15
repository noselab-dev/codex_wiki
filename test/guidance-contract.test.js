import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, '..');

test('wiki skill asset documents explicit wiki operations and codex storage', () => {
  const skillPath = path.join(packageRoot, 'skills', 'wiki', 'SKILL.md');
  const skill = readFileSync(skillPath, 'utf8');

  assert.match(skill, /^---/);
  assert.match(skill, /name:\s*wiki/);
  assert.match(skill, /wiki query/i);
  assert.match(skill, /wiki add/i);
  assert.match(skill, /wiki_read/i);
  assert.match(skill, /`\.codex\/wiki\/`/);
  assert.match(skill, /No vector embeddings/i);
});

test('project guidance snippet enforces explicit wiki routing', () => {
  const snippetPath = path.join(packageRoot, 'assets', 'AGENTS-wiki-snippet.md');
  const snippet = readFileSync(snippetPath, 'utf8');

  assert.match(snippet, /prefer `\$wiki`/i);
  assert.match(snippet, /wiki query/i);
  assert.match(snippet, /wiki add/i);
  assert.match(snippet, /wiki ingest/i);
  assert.match(snippet, /avoid implicit bare `wiki` noun activation/i);
  assert.match(snippet, /`\.codex\/wiki\/`/i);
});
