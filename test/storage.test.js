import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import {
  getWikiDir,
  readIndex,
  titleToSlug,
  writePage,
} from '../src/storage.js';

function makePage(filename, overrides = {}) {
  return {
    filename,
    frontmatter: {
      title: overrides.title ?? 'Runtime Notes',
      tags: overrides.tags ?? ['runtime'],
      created: '2026-04-15T00:00:00.000Z',
      updated: '2026-04-15T00:00:00.000Z',
      sources: overrides.sources ?? ['test'],
      links: overrides.links ?? [],
      category: overrides.category ?? 'architecture',
      confidence: overrides.confidence ?? 'high',
      schemaVersion: 1,
    },
    content: overrides.content ?? '\n# Runtime Notes\n\nSession start details.\n',
  };
}

test('writePage updates the generated index and rejects reserved filenames', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'project-wiki-storage-'));

  try {
    assert.throws(() => writePage(root, makePage('index.md')), /reserved/i);

    writePage(root, makePage('runtime-notes.md'));

    const wikiDir = getWikiDir(root);
    assert.equal(existsSync(path.join(wikiDir, 'runtime-notes.md')), true);

    const index = readIndex(root);
    assert.match(index ?? '', /Runtime Notes/);
    assert.match(readFileSync(path.join(wikiDir, 'index.md'), 'utf8'), /runtime-notes\.md/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('titleToSlug falls back to a deterministic hash-based filename when needed', () => {
  assert.match(titleToSlug('한글 제목'), /^page-[0-9a-f]{8}\.md$/);
});
