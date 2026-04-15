import { WIKI_SCHEMA_VERSION } from './types.js';
import {
  appendLogUnsafe,
  readPage,
  titleToSlug,
  updateIndexUnsafe,
  withWikiLock,
  writePageUnsafe,
} from './storage.js';

function extractWikiLinks(content) {
  const matches = content.match(/\[\[([^\]]+)\]\]/g);
  if (!matches) {
    return [];
  }

  return [...new Set(matches.map((match) => titleToSlug(match.slice(2, -2).trim())))];
}

function createPage(slug, input, now) {
  return {
    filename: slug,
    frontmatter: {
      title: input.title,
      tags: [...new Set(input.tags)],
      created: now,
      updated: now,
      sources: input.sources ?? [],
      links: extractWikiLinks(input.content),
      category: input.category,
      confidence: input.confidence ?? 'medium',
      schemaVersion: WIKI_SCHEMA_VERSION,
    },
    content: `\n# ${input.title}\n\n${input.content}\n`,
  };
}

function mergePage(existing, input, now) {
  const confidenceRank = { high: 3, medium: 2, low: 1 };
  const incomingConfidence = input.confidence ?? 'medium';
  const mergedConfidence = confidenceRank[incomingConfidence] >= confidenceRank[existing.frontmatter.confidence]
    ? incomingConfidence
    : existing.frontmatter.confidence;

  return {
    filename: existing.filename,
    frontmatter: {
      ...existing.frontmatter,
      tags: [...new Set([...existing.frontmatter.tags, ...input.tags])],
      updated: now,
      sources: [...new Set([...existing.frontmatter.sources, ...(input.sources ?? [])])],
      links: [...new Set([...existing.frontmatter.links, ...extractWikiLinks(input.content)])],
      confidence: mergedConfidence,
    },
    content: `${existing.content.trimEnd()}\n\n---\n\n## Update (${now})\n\n${input.content}\n`,
  };
}

export function ingestKnowledge(root, input) {
  const now = new Date().toISOString();
  const slug = titleToSlug(input.title);
  const result = { created: [], updated: [], totalAffected: 0 };

  withWikiLock(root, () => {
    const existing = readPage(root, slug);
    const page = existing ? mergePage(existing, input, now) : createPage(slug, input, now);
    writePageUnsafe(root, page);
    updateIndexUnsafe(root);

    if (existing) {
      result.updated.push(slug);
    } else {
      result.created.push(slug);
    }

    appendLogUnsafe(root, {
      timestamp: now,
      operation: 'ingest',
      pagesAffected: [...result.created, ...result.updated],
      summary: existing ? `Updated "${input.title}" with new content` : `Created new page "${input.title}"`,
    });
  });

  result.totalAffected = result.created.length + result.updated.length;
  return result;
}
