'use strict';

function counter(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError('Invalid token count');
  return value;
}

function optional(value) {
  return value === undefined ? 0 : counter(value);
}

function record(provider, input, output, cached) {
  counter(input);
  counter(output);
  if (cached !== undefined && counter(cached) > input) throw new TypeError('Invalid cache');
  if (!Number.isSafeInteger(input + output)) throw new RangeError('Unsafe total');
  return { provider, input, output, cached, total: input + output };
}

function codex(usage) {
  return record('Codex', usage.input_tokens, usage.output_tokens, usage.cached_input_tokens);
}

function claude(usage) {
  // Anthropic excludes both cache reads and writes from input_tokens.
  const input = counter(usage.input_tokens) + optional(usage.cache_creation_input_tokens)
    + optional(usage.cache_read_input_tokens);
  return record('Claude Code', input, usage.output_tokens, usage.cache_read_input_tokens);
}

function gemini(models) {
  if (!models || typeof models !== 'object' || Array.isArray(models) || !Object.keys(models).length) {
    throw new TypeError('Missing model counters');
  }
  let input = 0;
  let output = 0;
  let cached = 0;
  for (const { tokens } of Object.values(models)) {
    // prompt includes cached tokens. Do not add the separate input field.
    const prompt = counter(tokens.prompt);
    const modelInput = prompt + optional(tokens.tool);
    const modelOutput = counter(tokens.candidates) + optional(tokens.thoughts);
    if (tokens.total !== undefined && counter(tokens.total) !== modelInput + modelOutput) {
      throw new TypeError('Unreconciled Gemini total');
    }
    if (tokens.cached === undefined && prompt) cached = undefined;
    if (optional(tokens.cached) > prompt) throw new TypeError('Invalid cache');
    if (cached !== undefined) cached += optional(tokens.cached);
    input += modelInput;
    output += modelOutput;
  }
  return record('Gemini CLI', input, output, cached);
}

function* events(source) {
  const text = source.trim();
  if (!text) return;
  if (text.includes('\n')) {
    try {
      yield JSON.parse(text);
      return;
    } catch {
      // Some Gemini versions print startup notices before pretty JSON.
      // Only accept a complete trailing report after plain-text lines.
      const start = text.search(/^\s*\{/m);
      if (start > 0 && !/[{}\[\]]/.test(text.slice(0, start))) {
        try {
          const report = JSON.parse(text.slice(start));
          if (report?.stats?.models) {
            yield report;
            return;
          }
        } catch {
          // Fall through to line-by-line recovery.
        }
      }
    }
  }
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      yield JSON.parse(line);
    } catch {
      yield null;
    }
  }
}

function parseUsage(source) {
  const turns = [];
  let skipped = 0;
  let failed = 0;
  for (const event of events(source)) {
    try {
      if (event?.type === 'turn.failed') failed++;
      else if (event?.type === 'turn.completed') turns.push(codex(event.usage));
      else if (event?.type === 'result' && ('usage' in event || 'is_error' in event)) {
        if (event.is_error || event.subtype?.startsWith('error')) failed++;
        else turns.push(claude(event.usage));
      } else if (event?.stats?.models || (event?.error && event?.stats)) {
        if (event.error) failed++;
        else turns.push(gemini(event.stats.models));
      } else if (typeof event?.type !== 'string') skipped++;
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      skipped++;
    }
  }
  return { turns, total: sumTokens(turns), skipped, failed };
}

function sumTokens(turns) {
  const total = turns.reduce((sum, turn) => sum + turn.total, 0);
  if (!Number.isSafeInteger(total)) throw new RangeError('Token count exceeds safe precision.');
  return total;
}

function parseBatch(sources) {
  const unique = new Set(sources.map(source => source.trim()));
  const reports = Array.from(unique, parseUsage);
  const turns = reports.flatMap(r => r.turns);
  return {
    turns, total: sumTokens(turns),
    duplicates: sources.length - unique.size,
    empty: reports.filter(r => !r.turns.length).length,
    skipped: reports.reduce((n, r) => n + r.skipped, 0),
    failed: reports.reduce((n, r) => n + r.failed, 0)
  };
}

if (typeof module !== 'undefined') module.exports = { parseUsage, parseBatch, codex, claude, gemini };
