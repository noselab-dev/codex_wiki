import { appendLog, readAllPages } from './storage.js';

export function tokenize(text) {
  const lower = text.toLowerCase();
  const tokens = [];

  const latinMatches = lower.match(/[a-z0-9\u00C0-\u024F]+/g);
  if (latinMatches) {
    tokens.push(...latinMatches);
  }

  const cjkPattern = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]+/g;
  const cjkMatches = lower.match(cjkPattern);
  if (cjkMatches) {
    for (const segment of cjkMatches) {
      for (let index = 0; index < segment.length; index += 1) {
        tokens.push(segment[index]);
      }
      for (let index = 0; index < segment.length - 1; index += 1) {
        tokens.push(segment.slice(index, index + 2));
      }
    }
  }

  const remaining = lower
    .replace(/[a-z0-9\u00C0-\u024F]+/g, ' ')
    .replace(cjkPattern, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0 && /\p{L}/u.test(token));
  if (remaining.length > 0) {
    tokens.push(...remaining);
  }

  return tokens;
}

export function queryWiki(root, queryText, options = {}) {
  const pages = readAllPages(root);
  const queryLower = queryText.toLowerCase();
  const queryTerms = tokenize(queryText);
  const matches = [];

  for (const page of pages) {
    if (options.category && page.frontmatter.category !== options.category) {
      continue;
    }

    let score = 0;
    let snippet = '';

    if (options.tags?.length) {
      const overlap = options.tags.filter((tag) =>
        page.frontmatter.tags.some((pageTag) => pageTag.toLowerCase() === tag.toLowerCase()));
      score += overlap.length * 3;
    }

    for (const term of queryTerms) {
      if (page.frontmatter.tags.some((tag) => tag.toLowerCase().includes(term))) {
        score += 2;
      }
    }

    const titleLower = page.frontmatter.title.toLowerCase();
    if (titleLower.includes(queryLower)) {
      score += 5;
    } else {
      for (const term of queryTerms) {
        if (titleLower.includes(term)) {
          score += 2;
        }
      }
    }

    const contentLower = page.content.toLowerCase();
    for (const term of queryTerms) {
      const index = contentLower.indexOf(term);
      if (index !== -1) {
        score += 1;
        if (!snippet) {
          const start = Math.max(0, index - 40);
          const end = Math.min(contentLower.length, index + term.length + 80);
          const raw = page.content.slice(start, end).replace(/\n+/g, ' ').trim();
          snippet = `${start > 0 ? '...' : ''}${raw}${end < contentLower.length ? '...' : ''}`;
        }
      }
    }

    if (score > 0) {
      if (!snippet) {
        snippet = page.content.split('\n').find((line) => line.trim())?.trim() || '';
        if (snippet.length > 120) {
          snippet = `${snippet.slice(0, 117)}...`;
        }
      }
      matches.push({ page, snippet, score });
    }
  }

  matches.sort((left, right) => right.score - left.score);
  const limited = matches.slice(0, options.limit ?? 20);

  if (options.logQuery !== false) {
    appendLog(root, {
      timestamp: new Date().toISOString(),
      operation: 'query',
      pagesAffected: limited.map((match) => match.page.filename),
      summary: `Query "${queryText}" → ${limited.length} results (of ${matches.length} total)`,
    });
  }

  return limited;
}
