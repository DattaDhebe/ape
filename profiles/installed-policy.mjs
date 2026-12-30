import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sha256 } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/installed/protocol.mjs';
import { safeguarded } from '../eval/agent/installed/safeguard.mjs';
import { codingRequest } from './coding-delivery.mjs';
import { replyRequested } from './reply-target.mjs';

const plan = '36b823a8229151e4cff51cea20b21d2570a1939f2477490920c8bd36f8436a87';
const safeguard = 'b283d5accf177f5518d27b9638215bb4c654b068440117efcd9b9844a4d0a0d9';
const ledger = 'd19d864f6b92343b6eecd82c0267ed852f61f2d1ed2537191b2cf37e460b9188';

export async function directGuides(root, guide) {
  const read = async file => {
    const path = join(root, file);
    const stat = await lstat(path);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 32768) throw new Error('Unexpected project file.');
    return readFile(path, 'utf8');
  };
  for (const name of ['CLAUDE.local.md', '.claude', '.mcp.json', 'AGENTS.override.md']) {
    try {
      await lstat(join(root, name));
      return false;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  // Match the direct, fresh --agent all layout used during collection.
  // Build the expected receipt from constants, never from paths in the project.
  const raw = await read('.agent-prompt-engineer.json');
  const { madeGithub } = JSON.parse(raw);
  if (typeof madeGithub !== 'boolean') return false;
  const names = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md'];
  const entry = { bytes: null, sha256: sha256(guide) };
  const files = Object.fromEntries(names.map(name => [name, entry]));
  if (raw !== JSON.stringify({ version: 1, madeGithub, files }, null, 2) + '\n' ||
      !(await lstat(join(root, '.github'))).isDirectory()) return false;
  for (const name of names) if (await read(name) !== guide) return false;
  return true;
}

// A separate qualification for cold, one-call sessions using direct
// coding guides. Never substitute evidence from the general guide.
export async function installedPolicy({ agent, cwd, version, request, cold }) {
  if (agent !== 'claude' || cold !== true || !codingRequest(request) || !replyRequested(request)) return null;
  try {
    if (sha256(await source('plan.json')) !== plan || sha256(await source('safeguard.json')) !== safeguard) return null;
    const study = await protocol();
    if (study.planSha256 !== plan || version !== study.plan.agents[agent] ||
        !await directGuides(cwd, study.guide)) return null;
    const raw = await source('results.json');
    if (sha256(raw) !== ledger) return null;
    const proof = await safeguarded(study, JSON.parse(raw));
    if (proof.planSha256 !== safeguard || !proof.enabled[agent] ||
        study.items.some(t => codingRequest(t.request) && !replyRequested(t.request))) return null;
    return { profile: 'coding', agent, runtime: study.plan.runtime, guide: sha256(study.guide.trimEnd()),
      toolsHash: study.plan.tools[agent], developerParts: 0, requestHash: sha256(request) };
  } catch {
    return null;
  }
}
