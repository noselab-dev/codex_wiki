import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { writePage } from '../src/storage.js';
import { lintWiki } from '../src/lint.js';

test('lintWiki reports broken references and low-confidence pages', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'project-wiki-lint-'));

  try {
    writePage(root, {
      filename: 'runtime-notes.md',
      frontmatter: {
        title: 'Runtime Notes',
        tags: ['runtime'],
        created: '2026-02-01T00:00:00.000Z',
        updated: '2026-02-01T00:00:00.000Z',
        sources: ['test'],
        links: ['missing-page.md'],
        category: 'architecture',
        confidence: 'low',
        schemaVersion: 1,
      },
      content: '\n# Runtime Notes\n\nBroken reference example.\n',
    });

    const report = lintWiki(root);
    assert.equal(report.stats.brokenRefCount, 1);
    assert.equal(report.stats.lowConfidenceCount, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
