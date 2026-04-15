import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, '..');
const BLOCK_START = '<!-- codex-wiki:start -->';
const BLOCK_END = '<!-- codex-wiki:end -->';

function ensureDirectory(directoryPath) {
  mkdirSync(directoryPath, { recursive: true });
}

function resolveCodexHome(codexHome) {
  if (codexHome) {
    return codexHome;
  }
  const home = process.env.HOME;
  if (!home) {
    throw new Error('Unable to resolve HOME for Codex skill installation');
  }
  return path.join(home, '.codex');
}

function readGuidanceSnippet() {
  return readFileSync(path.join(packageRoot, 'assets', 'AGENTS-wiki-snippet.md'), 'utf8').trim();
}

function buildGuidanceBlock() {
  return `${BLOCK_START}\n${readGuidanceSnippet()}\n${BLOCK_END}\n`;
}

function upsertGuidanceBlock(existingContent) {
  const block = buildGuidanceBlock();
  const normalized = existingContent ?? '';
  const pattern = new RegExp(`${BLOCK_START}[\\s\\S]*?${BLOCK_END}\\n?`, 'm');

  if (pattern.test(normalized)) {
    return normalized.replace(pattern, block);
  }

  const trimmed = normalized.trimEnd();
  if (!trimmed) {
    return block;
  }
  return `${trimmed}\n\n${block}`;
}

export function installWikiAssets({ codexHome, projectRoot } = {}) {
  if (!projectRoot) {
    throw new Error('projectRoot is required');
  }

  const resolvedCodexHome = resolveCodexHome(codexHome);
  const skillSource = path.join(packageRoot, 'skills', 'wiki', 'SKILL.md');
  const skillTargetDir = path.join(resolvedCodexHome, 'skills', 'wiki');
  const skillTarget = path.join(skillTargetDir, 'SKILL.md');
  ensureDirectory(skillTargetDir);
  copyFileSync(skillSource, skillTarget);

  const agentsPath = path.join(projectRoot, 'AGENTS.md');
  const existingAgents = existsSync(agentsPath) ? readFileSync(agentsPath, 'utf8') : '';
  const nextAgents = upsertGuidanceBlock(existingAgents);
  writeFileSync(agentsPath, nextAgents, 'utf8');

  return {
    skillPath: skillTarget,
    agentsPath,
  };
}

export { BLOCK_START, BLOCK_END, upsertGuidanceBlock };
