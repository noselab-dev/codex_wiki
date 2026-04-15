import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { writePage } from '../src/storage.js';
import { queryWiki } from '../src/query.js';

function page(filename, title, content, tags = ['runtime']) {
  return {
    filename,
    frontmatter: {
      title,
      tags,
      created: '2026-04-15T00:00:00.000Z',
      updated: '2026-04-15T00:00:00.000Z',
      sources: ['test'],
      links: [],
      category: 'architecture',
      confidence: 'high',
      schemaVersion: 1,
    },
    content,
  };
}

test('queryWiki scores title, tag, and content matches', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'project-wiki-query-'));

  try {
    writePage(root, page(
      'runtime-notes.md',
      'Runtime Session Start',
      '\n# Runtime Session Start\n\nSession-start uses native hooks.\n',
      ['runtime', 'hooks'],
    ));

    const matches = queryWiki(root, 'session-start');
    assert.equal(matches[0]?.page.filename, 'runtime-notes.md');
    assert.ok(matches[0]?.score > 0);
    assert.match(matches[0]?.snippet ?? '', /Session-start/i);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('queryWiki supports CJK token matching', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'project-wiki-query-cjk-'));

  try {
    writePage(root, page(
      'korean-auth.md',
      '인증 메모',
      '\n# 인증 메모\n\n이 페이지는 인증 흐름을 설명합니다.\n',
      ['인증'],
    ));

    const matches = queryWiki(root, '인증');
    assert.equal(matches[0]?.page.filename, 'korean-auth.md');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
