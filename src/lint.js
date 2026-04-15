import { DEFAULT_WIKI_CONFIG } from './types.js';
import { appendLog, readAllPages } from './storage.js';

function detectStructuralContradictions(pages, issues) {
  const slugGroups = new Map();

  for (const page of pages) {
    const prefix = page.filename.split('-').slice(0, 2).join('-');
    if (!slugGroups.has(prefix)) {
      slugGroups.set(prefix, []);
    }
    slugGroups.get(prefix).push(page);
  }

  for (const group of slugGroups.values()) {
    if (group.length < 2) {
      continue;
    }

    const confidences = new Set(group.map((page) => page.frontmatter.confidence));
    if (confidences.size > 1 && confidences.has('high') && confidences.has('low')) {
      issues.push({
        page: group[0].filename,
        severity: 'warning',
        type: 'structural-contradiction',
        message: `Conflicting confidence levels for related pages: ${group.map((page) => `"${page.frontmatter.title}"`).join(', ')}`,
      });
    }
  }
}

export function lintWiki(root, config = DEFAULT_WIKI_CONFIG) {
  const pages = readAllPages(root);
  const issues = [];
  const pageFilenames = new Set(pages.map((page) => page.filename));
  const incomingLinks = new Map();

  for (const page of pages) {
    for (const link of page.frontmatter.links) {
      if (!incomingLinks.has(link)) {
        incomingLinks.set(link, new Set());
      }
      incomingLinks.get(link).add(page.filename);
    }
  }

  const staleThresholdMs = config.staleDays * 24 * 60 * 60 * 1000;
  const now = Date.now();

  for (const page of pages) {
    if (!incomingLinks.has(page.filename) || incomingLinks.get(page.filename).size === 0) {
      issues.push({
        page: page.filename,
        severity: 'info',
        type: 'orphan',
        message: `No other pages link to "${page.frontmatter.title}"`,
      });
    }

    const updatedAt = new Date(page.frontmatter.updated).getTime();
    if (now - updatedAt > staleThresholdMs) {
      const daysSince = Math.floor((now - updatedAt) / (24 * 60 * 60 * 1000));
      issues.push({
        page: page.filename,
        severity: 'warning',
        type: 'stale',
        message: `"${page.frontmatter.title}" not updated in ${daysSince} days`,
      });
    }

    for (const link of page.frontmatter.links) {
      if (!pageFilenames.has(link)) {
        issues.push({
          page: page.filename,
          severity: 'error',
          type: 'broken-ref',
          message: `Broken link to "${link}" from "${page.frontmatter.title}"`,
        });
      }
    }

    if (page.frontmatter.confidence === 'low') {
      issues.push({
        page: page.filename,
        severity: 'info',
        type: 'low-confidence',
        message: `"${page.frontmatter.title}" has low confidence`,
      });
    }

    const contentSize = Buffer.byteLength(page.content, 'utf8');
    if (contentSize > config.maxPageSize) {
      issues.push({
        page: page.filename,
        severity: 'warning',
        type: 'oversized',
        message: `"${page.frontmatter.title}" exceeds the recommended size`,
      });
    }
  }

  detectStructuralContradictions(pages, issues);

  const stats = {
    totalPages: pages.length,
    orphanCount: issues.filter((issue) => issue.type === 'orphan').length,
    staleCount: issues.filter((issue) => issue.type === 'stale').length,
    brokenRefCount: issues.filter((issue) => issue.type === 'broken-ref').length,
    lowConfidenceCount: issues.filter((issue) => issue.type === 'low-confidence').length,
    oversizedCount: issues.filter((issue) => issue.type === 'oversized').length,
    contradictionCount: issues.filter((issue) => issue.type === 'structural-contradiction').length,
  };

  appendLog(root, {
    timestamp: new Date().toISOString(),
    operation: 'lint',
    pagesAffected: [...new Set(issues.map((issue) => issue.page))],
    summary: `Lint: ${issues.length} issues`,
  });

  return { issues, stats };
}
