---
name: wiki
description: Persistent markdown project wiki stored under .codex/wiki with keyword search and explicit wiki operations
triggers: ["wiki add", "wiki lint", "wiki query", "wiki read", "wiki delete", "wiki ingest", "wiki refresh"]
---

# Wiki

Persistent, self-maintained markdown knowledge base for project and session knowledge.

## Routing

- prefer `$wiki`
- allow clear task verbs such as `wiki query`, `wiki add`, `wiki read`, `wiki delete`, `wiki ingest`, `wiki lint`, and `wiki refresh`
- avoid implicit bare `wiki` noun activation

## Operations

### Ingest
```text
wiki_ingest({ title: "Auth Architecture", content: "...", tags: ["auth", "architecture"], category: "architecture" })
```

### Query
```text
wiki_query({ query: "authentication", tags: ["auth"], category: "architecture" })
```

### Lint
```text
wiki_lint()
```

### Quick Add
```text
wiki_add({ title: "Page Title", content: "...", tags: ["tag1"], category: "decision" })
```

### List / Read / Delete
```text
wiki_list()
wiki_read({ page: "auth-architecture" })
wiki_delete({ page: "outdated-page" })
wiki_refresh()
```

## Categories
`architecture`, `decision`, `pattern`, `debugging`, `environment`, `session-log`, `reference`, `convention`

## Storage
- Pages: `.codex/wiki/*.md`
- Index: `.codex/wiki/index.md`
- Log: `.codex/wiki/log.md`

## Cross-References
Use `[[page-name]]` wiki-link syntax to create cross-references between pages.

## Hard Constraints
- No vector embeddings — query uses keyword + tag matching only
- Wiki files remain local project state under `.codex/wiki/`
