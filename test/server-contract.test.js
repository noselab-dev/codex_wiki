import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWikiServerTools } from '../src/server.js';

test('wiki server exposes the expected tool names', () => {
  const names = buildWikiServerTools().map((tool) => tool.name);
  assert.deepEqual(names, [
    'wiki_ingest',
    'wiki_query',
    'wiki_lint',
    'wiki_add',
    'wiki_list',
    'wiki_read',
    'wiki_delete',
    'wiki_refresh',
  ]);
});
