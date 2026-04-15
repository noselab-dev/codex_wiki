import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { pathToFileURL } from 'node:url';
import {
  appendLog,
  deletePage,
  ingestKnowledge,
  lintWiki,
  listPages,
  normalizeWikiPageName,
  queryWiki,
  readIndex,
  readPage,
  titleToSlug,
  updateIndexUnsafe,
  withWikiLock,
} from './index.js';

const WIKI_CATEGORIES = [
  'architecture',
  'decision',
  'pattern',
  'debugging',
  'environment',
  'session-log',
  'reference',
  'convention',
];

function text(data) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  };
}

function errorText(message) {
  return {
    content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
    isError: true,
  };
}

function resolveRoot(args) {
  return typeof args.workingDirectory === 'string' ? args.workingDirectory : process.cwd();
}

export function buildWikiServerTools() {
  return [
    {
      name: 'wiki_ingest',
      description: 'Process knowledge into wiki pages. Creates new pages or merges into existing ones.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', maxLength: 200 },
          content: { type: 'string', maxLength: 50000 },
          tags: { type: 'array', items: { type: 'string', maxLength: 50 }, maxItems: 20 },
          category: { type: 'string', enum: WIKI_CATEGORIES },
          sources: { type: 'array', items: { type: 'string', maxLength: 200 }, maxItems: 20 },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          workingDirectory: { type: 'string' },
        },
        required: ['title', 'content', 'tags', 'category'],
      },
    },
    {
      name: 'wiki_query',
      description: 'Search wiki pages by keywords and tags. Returns raw matches for synthesis.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          category: { type: 'string', enum: WIKI_CATEGORIES },
          limit: { type: 'integer', minimum: 1, maximum: 50 },
          workingDirectory: { type: 'string' },
        },
        required: ['query'],
      },
    },
    {
      name: 'wiki_lint',
      description: 'Run health checks on the wiki.',
      inputSchema: {
        type: 'object',
        properties: {
          workingDirectory: { type: 'string' },
        },
      },
    },
    {
      name: 'wiki_add',
      description: 'Quick-add a single wiki page. Rejects overwrites; use wiki_ingest to merge.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', maxLength: 200 },
          content: { type: 'string', maxLength: 50000 },
          tags: { type: 'array', items: { type: 'string', maxLength: 50 }, maxItems: 20 },
          category: { type: 'string', enum: WIKI_CATEGORIES },
          workingDirectory: { type: 'string' },
        },
        required: ['title', 'content'],
      },
    },
    {
      name: 'wiki_list',
      description: 'List wiki pages and return the generated index when present.',
      inputSchema: {
        type: 'object',
        properties: {
          workingDirectory: { type: 'string' },
        },
      },
    },
    {
      name: 'wiki_read',
      description: 'Read a specific wiki page.',
      inputSchema: {
        type: 'object',
        properties: {
          page: { type: 'string' },
          workingDirectory: { type: 'string' },
        },
        required: ['page'],
      },
    },
    {
      name: 'wiki_delete',
      description: 'Delete a wiki page and refresh the index.',
      inputSchema: {
        type: 'object',
        properties: {
          page: { type: 'string' },
          workingDirectory: { type: 'string' },
        },
        required: ['page'],
      },
    },
    {
      name: 'wiki_refresh',
      description: 'Rebuild the wiki index and refresh derived metadata surfaces.',
      inputSchema: {
        type: 'object',
        properties: {
          workingDirectory: { type: 'string' },
        },
      },
    },
  ];
}

export async function handleWikiToolCall(request) {
  const { name, arguments: args = {} } = request.params;
  const root = resolveRoot(args);

  try {
    switch (name) {
      case 'wiki_ingest':
        return text(ingestKnowledge(root, {
          title: String(args.title || ''),
          content: String(args.content || ''),
          tags: Array.isArray(args.tags) ? args.tags.map(String) : [],
          category: String(args.category || 'reference'),
          sources: Array.isArray(args.sources) ? args.sources.map(String) : undefined,
          confidence: typeof args.confidence === 'string' ? args.confidence : undefined,
        }));
      case 'wiki_query':
        return text(queryWiki(root, String(args.query || ''), {
          tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
          category: typeof args.category === 'string' ? args.category : undefined,
          limit: typeof args.limit === 'number' ? args.limit : undefined,
        }));
      case 'wiki_lint':
        return text(lintWiki(root));
      case 'wiki_add': {
        const title = String(args.title || '');
        const slug = titleToSlug(title);
        if (readPage(root, slug)) {
          return errorText(`Page "${slug}" already exists. Use wiki_ingest to merge into it.`);
        }
        return text(ingestKnowledge(root, {
          title,
          content: String(args.content || ''),
          tags: Array.isArray(args.tags) ? args.tags.map(String) : [],
          category: String(args.category || 'reference'),
        }));
      }
      case 'wiki_list':
        return text({ pages: listPages(root), index: readIndex(root) });
      case 'wiki_read': {
        const page = readPage(root, normalizeWikiPageName(String(args.page || '')));
        if (!page) {
          return errorText('Wiki page not found');
        }
        return text(page);
      }
      case 'wiki_delete': {
        const page = normalizeWikiPageName(String(args.page || ''));
        const deleted = deletePage(root, page);
        if (!deleted) {
          return errorText(`Wiki page not found or reserved: ${page}`);
        }
        appendLog(root, {
          timestamp: new Date().toISOString(),
          operation: 'delete',
          pagesAffected: [page],
          summary: `Deleted wiki page ${page}`,
        });
        return text({ deleted: true, page });
      }
      case 'wiki_refresh':
        withWikiLock(root, () => {
          updateIndexUnsafe(root);
        });
        appendLog(root, {
          timestamp: new Date().toISOString(),
          operation: 'refresh',
          pagesAffected: listPages(root),
          summary: 'Refreshed wiki index and derived metadata surfaces',
        });
        return text({ refreshed: true, pages: listPages(root), index: readIndex(root) });
      default:
        return errorText(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return errorText(error instanceof Error ? error.message : String(error));
  }
}

export function createWikiServer() {
  const server = new Server(
    { name: 'project-wiki', version: '0.1.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: buildWikiServerTools(),
  }));
  server.setRequestHandler(CallToolRequestSchema, handleWikiToolCall);

  return server;
}

export async function startServer() {
  const server = createWikiServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  return server;
}

function isDirectRun() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isDirectRun()) {
  startServer().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
