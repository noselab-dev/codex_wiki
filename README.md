# Codex Wiki

Reusable local project wiki package for Codex-compatible MCP usage.

## What it provides

- local markdown wiki storage under `.codex/wiki/`
- explicit MCP tools: `wiki_ingest`, `wiki_query`, `wiki_lint`, `wiki_add`, `wiki_list`, `wiki_read`, `wiki_delete`, `wiki_refresh`
- keyword and tag based search
- generated `index.md` and append-only `log.md`
- reusable `wiki` skill and project `AGENTS.md` guidance assets
- installer for copying the skill into Codex home and seeding explicit wiki routing guidance

## Storage layout

- `.codex/wiki/*.md`
- `.codex/wiki/index.md`
- `.codex/wiki/log.md`

## Explicit usage model

This package follows an explicit wiki workflow:

- prefer `$wiki`
- allow `wiki query`, `wiki add`, `wiki read`, `wiki delete`, `wiki ingest`, `wiki lint`, `wiki refresh`
- avoid implicit bare `wiki` noun activation

## Codex setup

Register an MCP server entry in your Codex configuration that launches:

```bash
node /absolute/path/to/codex_wiki/src/server.js
```

Point the path at this repository's checked out location.

## Install skill and project guidance

Install the packaged skill into Codex home and write a marked wiki guidance block into a project:

```bash
node ./bin/codex-wiki-install.js --project-root /absolute/path/to/project
```

You can override Codex home if needed:

```bash
node ./bin/codex-wiki-install.js --project-root /absolute/path/to/project --codex-home /absolute/path/to/codex-home
```

The installer writes:

- `skills/wiki/SKILL.md` inside the selected Codex home
- a marked `codex-wiki` block inside the target project's `AGENTS.md`

## Verification

- `npm test`
- `node -e "import('./src/server.js').then((m) => console.log(m.buildWikiServerTools().map((tool) => tool.name).join(',')))"`
- `node ./bin/codex-wiki-install.js --project-root /tmp/example-project --codex-home /tmp/example-codex-home`
