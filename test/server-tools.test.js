import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { handleWikiToolCall } from '../src/server.js';

function makeRequest(name, args = {}) {
  return {
    params: {
      name,
      arguments: args,
    },
  };
}

function textOf(response) {
  return response.content?.[0]?.text ?? '';
}

test('wiki_add creates a page and wiki_read returns it', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'project-wiki-server-'));

  try {
    const add = await handleWikiToolCall(makeRequest('wiki_add', {
      title: 'Runtime Notes',
      content: 'Session start info',
      tags: ['runtime'],
      category: 'architecture',
      workingDirectory: root,
    }));
    const read = await handleWikiToolCall(makeRequest('wiki_read', {
      page: 'runtime-notes',
      workingDirectory: root,
    }));

    assert.match(textOf(add), /runtime-notes\.md/);
    assert.match(textOf(read), /Runtime Notes/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('wiki_query returns stored matches', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'project-wiki-server-query-'));

  try {
    await handleWikiToolCall(makeRequest('wiki_add', {
      title: 'Auth Notes',
      content: 'Authentication uses a translator service.',
      tags: ['auth'],
      category: 'reference',
      workingDirectory: root,
    }));

    const query = await handleWikiToolCall(makeRequest('wiki_query', {
      query: 'authentication',
      workingDirectory: root,
    }));

    assert.match(textOf(query), /auth-notes\.md/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('unknown tool calls return structured errors', async () => {
  const response = await handleWikiToolCall(makeRequest('wiki_nope'));
  assert.equal(response.isError, true);
  assert.match(textOf(response), /Unknown tool/);
});
