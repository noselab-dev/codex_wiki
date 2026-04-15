import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { WIKI_SCHEMA_VERSION } from './types.js';

const INDEX_FILE = 'index.md';
const LOG_FILE = 'log.md';
const RESERVED_FILES = new Set([INDEX_FILE, LOG_FILE]);

function atomicWriteFileSync(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, content, 'utf8');
  renameSync(tmpPath, filePath);
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function withFileLockSync(lockPath, fn, options = {}) {
  const timeoutMs = options.timeoutMs ?? 5_000;
  const retryDelayMs = options.retryDelayMs ?? 50;
  const deadline = Date.now() + timeoutMs;

  while (true) {
    try {
      mkdirSync(lockPath, { recursive: false });
      break;
    } catch (error) {
      if (error?.code !== 'EEXIST') {
        throw error;
      }
      if (Date.now() >= deadline) {
        throw new Error(`Timed out acquiring wiki lock at ${lockPath}`);
      }
      sleepSync(retryDelayMs);
    }
  }

  try {
    return fn();
  } finally {
    rmSync(lockPath, { recursive: true, force: true });
  }
}

export function getWikiDir(root) {
  return join(root, '.codex', 'wiki');
}

export function ensureWikiDir(root) {
  const wikiDir = getWikiDir(root);
  mkdirSync(wikiDir, { recursive: true });
  const codexRoot = join(root, '.codex');
  mkdirSync(codexRoot, { recursive: true });
  const gitignorePath = join(codexRoot, '.gitignore');

  if (existsSync(gitignorePath)) {
    const content = readFileSync(gitignorePath, 'utf8');
    if (!content.includes('wiki/')) {
      atomicWriteFileSync(gitignorePath, `${content.trimEnd()}\nwiki/\n`);
    }
  } else {
    atomicWriteFileSync(gitignorePath, 'wiki/\n');
  }

  return wikiDir;
}

export function withWikiLock(root, fn) {
  const wikiDir = ensureWikiDir(root);
  return withFileLockSync(join(wikiDir, '.wiki-lock'), fn);
}

function parseSimpleYaml(yaml) {
  const result = {};

  for (const line of yaml.split('\n')) {
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) {
      continue;
    }
    const key = line.slice(0, colonIndex).trim();
    let value = line.slice(colonIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value
        .slice(1, -1)
        .replace(/\\(\\|"|n|r)/g, (_, ch) => {
          if (ch === 'n') return '\n';
          if (ch === 'r') return '\r';
          return ch;
        });
    }
    if (key) {
      result[key] = value;
    }
  }

  return result;
}

function parseYamlArray(value) {
  if (!value) {
    return [];
  }

  const trimmed = value.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return trimmed
      .slice(1, -1)
      .split(',')
      .map((entry) => entry.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean)
      .map((entry) => entry.replace(/\\(\\|"|n|r)/g, (_, ch) => {
        if (ch === 'n') return '\n';
        if (ch === 'r') return '\r';
        return ch;
      }));
  }

  return trimmed ? [trimmed] : [];
}

function escapeYaml(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r');
}

export function parseFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) {
    return null;
  }

  try {
    const frontmatter = parseSimpleYaml(match[1]);
    return {
      frontmatter: {
        title: String(frontmatter.title || ''),
        tags: parseYamlArray(frontmatter.tags),
        created: String(frontmatter.created || new Date().toISOString()),
        updated: String(frontmatter.updated || new Date().toISOString()),
        sources: parseYamlArray(frontmatter.sources),
        links: parseYamlArray(frontmatter.links),
        category: String(frontmatter.category || 'reference'),
        confidence: String(frontmatter.confidence || 'medium'),
        schemaVersion: Number(frontmatter.schemaVersion) || WIKI_SCHEMA_VERSION,
      },
      content: match[2],
    };
  } catch {
    return null;
  }
}

export function serializePage(page) {
  const fm = page.frontmatter;
  const yaml = [
    `title: "${escapeYaml(fm.title)}"`,
    `tags: [${fm.tags.map((tag) => `"${escapeYaml(tag)}"`).join(', ')}]`,
    `created: ${fm.created}`,
    `updated: ${fm.updated}`,
    `sources: [${fm.sources.map((source) => `"${escapeYaml(source)}"`).join(', ')}]`,
    `links: [${fm.links.map((link) => `"${escapeYaml(link)}"`).join(', ')}]`,
    `category: ${fm.category}`,
    `confidence: ${fm.confidence}`,
    `schemaVersion: ${fm.schemaVersion}`,
  ].join('\n');

  return `---\n${yaml}\n---\n${page.content}`;
}

function safeWikiPath(wikiDir, filename) {
  if (filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    return null;
  }

  const filePath = join(wikiDir, filename);
  const resolved = resolve(filePath);
  const resolvedWikiDir = resolve(wikiDir);
  if (resolved !== resolvedWikiDir && !resolved.startsWith(`${resolvedWikiDir}${sep}`)) {
    return null;
  }

  return filePath;
}

export function readPage(root, filename) {
  const filePath = safeWikiPath(getWikiDir(root), filename);
  if (!filePath || !existsSync(filePath)) {
    return null;
  }

  const parsed = parseFrontmatter(readFileSync(filePath, 'utf8'));
  if (!parsed) {
    return null;
  }

  return {
    filename,
    frontmatter: parsed.frontmatter,
    content: parsed.content,
  };
}

export function listPages(root) {
  const wikiDir = getWikiDir(root);
  if (!existsSync(wikiDir)) {
    return [];
  }

  return readdirSync(wikiDir)
    .filter((entry) => entry.endsWith('.md') && !RESERVED_FILES.has(entry))
    .sort();
}

export function readAllPages(root) {
  return listPages(root)
    .map((filename) => readPage(root, filename))
    .filter(Boolean);
}

export function readIndex(root) {
  const indexPath = join(getWikiDir(root), INDEX_FILE);
  return existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : null;
}

export function readLog(root) {
  const logPath = join(getWikiDir(root), LOG_FILE);
  return existsSync(logPath) ? readFileSync(logPath, 'utf8') : null;
}

export function writePageUnsafe(root, page, options = {}) {
  if (!options.allowReserved && RESERVED_FILES.has(page.filename)) {
    throw new Error(`Cannot write to reserved wiki file: ${page.filename}`);
  }

  const wikiDir = ensureWikiDir(root);
  const filePath = safeWikiPath(wikiDir, page.filename);
  if (!filePath) {
    throw new Error(`Invalid wiki page filename: ${page.filename}`);
  }

  atomicWriteFileSync(filePath, serializePage(page));
}

export function deletePageUnsafe(root, filename) {
  if (RESERVED_FILES.has(filename)) {
    return false;
  }

  const filePath = safeWikiPath(getWikiDir(root), filename);
  if (!filePath || !existsSync(filePath)) {
    return false;
  }

  unlinkSync(filePath);
  return true;
}

export function updateIndexUnsafe(root) {
  const pages = readAllPages(root);
  const byCategory = new Map();

  for (const page of pages) {
    const category = page.frontmatter.category;
    if (!byCategory.has(category)) {
      byCategory.set(category, []);
    }
    byCategory.get(category).push(page);
  }

  const lines = [
    '# Wiki Index',
    '',
    `> ${pages.length} pages | Last updated: ${new Date().toISOString()}`,
    '',
  ];

  for (const category of [...byCategory.keys()].sort()) {
    lines.push(`## ${category}`);
    lines.push('');
    for (const page of byCategory.get(category)) {
      const summaryLine = page.content.split('\n').find((line) => line.trim())?.trim() || '';
      const summary = summaryLine.length > 80 ? `${summaryLine.slice(0, 77)}...` : summaryLine;
      lines.push(`- [${page.frontmatter.title}](${page.filename}) — ${summary}`);
    }
    lines.push('');
  }

  atomicWriteFileSync(join(ensureWikiDir(root), INDEX_FILE), lines.join('\n'));
}

export function appendLogUnsafe(root, entry) {
  const wikiDir = ensureWikiDir(root);
  const logPath = join(wikiDir, LOG_FILE);
  const existing = existsSync(logPath) ? readFileSync(logPath, 'utf8') : '# Wiki Log\n\n';
  const logLine = `## [${entry.timestamp}] ${entry.operation}\n`
    + `- **Pages:** ${entry.pagesAffected.join(', ') || 'none'}\n`
    + `- **Summary:** ${entry.summary}\n\n`;
  atomicWriteFileSync(logPath, `${existing}${logLine}`);
}

export function writePage(root, page, options = {}) {
  withWikiLock(root, () => {
    writePageUnsafe(root, page, options);
    updateIndexUnsafe(root);
  });
}

export function deletePage(root, filename) {
  return withWikiLock(root, () => {
    const deleted = deletePageUnsafe(root, filename);
    if (deleted) {
      updateIndexUnsafe(root);
    }
    return deleted;
  });
}

export function appendLog(root, entry) {
  withWikiLock(root, () => {
    appendLogUnsafe(root, entry);
  });
}

export function titleToSlug(title) {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);

  if (!base) {
    let hash = 0;
    for (let index = 0; index < title.length; index += 1) {
      hash = ((hash << 5) - hash + title.charCodeAt(index)) | 0;
    }
    return `page-${Math.abs(hash).toString(16).padStart(8, '0')}.md`;
  }

  return `${base}.md`;
}

export function normalizeWikiPageName(page) {
  return page.endsWith('.md') ? page : `${page}.md`;
}
