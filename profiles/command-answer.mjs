import { projectCommand } from './work.mjs';

// Only explicit requests for the command itself. "Run the build" and
// "How do I test this?" need the normal agent. Never infer a subcommand
// from quoted text, a package name or an option.
export function lookupTopic(request) {
  if (typeof request !== 'string' || request.length > 160 || /[^a-zA-Z ,.?'’-]/.test(request)) return null;
  const text = request.trim().toLowerCase().replaceAll('’', "'").replace(/ +/g, ' ')
    .replace(/^(?:(?:hi|hey),? |please )/, '').replace(/[?.]$/, '')
    .replace(/,? please$/, '').replace(/(?:[,?.] *| +)(?:just|only) (?:the )?command(?: itself)?$/, '')
    .replace(/(?:[,?.] *| +)(?:command only|nothing else|no explanation)$/, '');
  if (!/\bcommand\b/.test(text) || /[,.?]/.test(text) || /\b(?:project|package) (?:project|package)\b/.test(text)) return null;
  const tests = /\b(?:test|tests|testing)\b/.test(text);
  if (tests === /\b(?:builds?|compile|compiles|building)\b/.test(text)) return null;
  const topic = tests ? 'test' : 'build';
  // Keep action verbs intact until the entire remaining phrase is matched.
  const normalized = text.replace(/\b(?:this |the |our |my )?(?:project|repo|repository|package|codebase)(?:'s)?\b/g, 'project')
    .replace(/ (?:inside|in|from|for|on) (?:project|this checkout|the root|the project root)$/, '')
    .replace(/ (?:here|locally|by default)$/, '')
    .replace(/\b(?:(?:the|our|this|normal|full|standard|regular|usual|default|local|entire|all|exact|whole|shell|terminal) )+/g, '')
    .replace(/\bproject (?=(?:(?:test|build|testing|tests) )?command\b|(?:test suite|tests|test|build)$)/g, '')
    .replace(/\b(?:test suite|tests|testing)\b/g, 'test')
    .replace(/\b(?:compile|building)\b/g, 'build')
    .replace(/\b(?:build|test) project$/, topic)
    .replace(/^(what|which) command (?:builds|compiles) project$/, '$1 command runs build')
    .replace(/^(what|which) command test$/, '$1 command runs test');
  const direct = normalized.replace(/^(?:just |only )?(?:(?:(?:can|could|would) you (?:please )?)?(?:give me|tell me|show me|remind me of|send me|share|print|return|provide)|what is|what's|i need|i want|which is) /, '');
  const query = direct.replace(/ (?:only|and nothing else)$/, '');
  const action = query.match(/^(?:(test|build) command|command (?:for|to|for running|to run|to execute|that runs) (test|build)|(?:which|what) command (?:(?:do|should|can|would) (?:i|we) (?:type|run|use|enter) (?:for|to) (?:run |start |execute )?|(?:will |can )?(?:runs?|starts?|executes?|triggers?) )(test|build))$/);
  return action && action.slice(1).includes(topic) ? topic : null;
}

// A trusted application supplies its in-memory commandMemory and fresh
// snapshot reader. It must already enforce its own project rules, policy
// and session boundary. A miss always returns null. No command is executed.
export async function commandAnswer(request, { memory, snapshot, commandOnly, fresh, enabled } = {}) {
  if (enabled !== true || fresh !== true || commandOnly !== true) return null;
  const topic = lookupTopic(request);
  if (!topic || typeof snapshot !== 'function') return null;
  try {
    const current = await snapshot();
    const suggestion = memory.suggest(topic + ' command?', current);
    if (!suggestion) return null;
    const confirmed = await snapshot();
    if (!confirmed || !current || confirmed.fingerprint !== current.fingerprint ||
        confirmed.manager !== current.manager || confirmed[topic] !== current[topic]) {
      memory.clear();
      return null;
    }
    const check = memory.suggest(topic + ' command?', confirmed);
    const command = projectCommand(confirmed.manager, topic);
    return command && command === confirmed[topic] && check?.command === command &&
      suggestion.command === command && check.topic === topic && suggestion.topic === topic ? command : null;
  } catch {
    try { memory?.clear(); } catch {}
    return null;
  }
}
