'use strict';

// Normalize separators for Windows paths only. Do not merge distinct POSIX paths.
function projectKey(cwd, projectHash, identifier) {
  if (typeof cwd === 'string' && /^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(cwd)) {
    const path = cwd.startsWith('/') ? cwd : cwd.replaceAll('\\', '/');
    return identifier('directory', path.replace(/\/+$/, '') || '/').slice(0,12);
  }
  if (typeof projectHash === 'string' && projectHash.trim()) {
    return identifier('projectHash',projectHash).slice(0,12);
  }
  return null;
}

function sessionParser({ identifier, knownModel, codex, claude, gemini }) {
  function snapshot(key, timestamp, usage) {
    if (typeof timestamp !== 'string' || !Number.isFinite(Date.parse(timestamp))) {
      throw new TypeError('Missing event time');
    }
    return { key, time: Date.parse(timestamp), day: new Date(timestamp).toISOString().slice(0, 10), ...usage };
  }

  // Transcript formats differ from the summary exports handled by the offline page.
  function readSession(agent, source, fallback) {
    // Node retains a leading UTF-8 BOM when decoding files. Browser File.text strips it.
    if (source.startsWith('\uFEFF')) source = source.slice(1);
    let session;
    let model;
    let project;
    let mixed = false;
    let context;
    const rows = [];
    let rejected = 0;

    function visit(event) {
      if (agent === 'gemini') {
        if (event.sessionId && event.sessionId !== session) {
          session = event.sessionId;
          project = null;
        }
        project = projectKey(event.cwd,event.projectHash,identifier) || project;
      }
      if (agent === 'codex') {
        if (event.type === 'session_meta') {
          session = event.payload?.id;
          project = projectKey(event.payload?.cwd,null,identifier);
        }
        const data = event.payload;
        if (event.type === 'turn_context') {
          project = projectKey(data?.cwd,null,identifier) || project;
          const next = knownModel('Codex', data?.model);
          if (rows.length && model !== next) mixed = true;
          model = next;
        }
        if (event.type !== 'event_msg' || data?.type !== 'token_count') return;
        const usage = data.info?.total_token_usage;
        const limit = data.info?.model_context_window;
        const used = data.info?.last_token_usage?.total_tokens;
        const time = Date.parse(event.timestamp);
        if (Number.isFinite(time) && (!context || time >= context.time) &&
            Number.isSafeInteger(limit) && limit > 0 && Number.isSafeInteger(used) && used >= 0) {
          context = { time, used, limit, ...(project ? { project } : {}), ...(model ? { model } : {}) };
        }
        if (usage) rows.push({
          ...snapshot(identifier(session), event.timestamp, codex(usage)),
          project, sid: identifier(session), model: usage.cache_write_input_tokens ? null : model
        });
      } else if (agent === 'claude') {
        if (event.type === 'user' || event.type === 'assistant') {
          if (event.sessionId && event.sessionId !== session) {
            session = event.sessionId;
            project = null;
          }
          project = projectKey(event.cwd,null,identifier) || project;
        }
        const message = event.message;
        if (event.type !== 'assistant' || !message?.usage || message.model === '<synthetic>') return;
        const key = identifier(message.id, event.requestId || message.id);
        const usage = message.usage;
        const writes = usage.cache_creation_input_tokens ?? 0;
        const write60 = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
        const write5 = usage.cache_creation?.ephemeral_5m_input_tokens ?? (writes - write60);
        const valid = [write5, write60].every(n => Number.isSafeInteger(n) && n >= 0) &&
          write5 + write60 === writes;
        rows.push({
          ...snapshot(key, event.timestamp, claude(usage)),
          project, sid: identifier(event.sessionId || fallback || key), model: valid ? knownModel('Claude Code', message.model) : null,
          write5: valid ? write5 : 0, write60: valid ? write60 : 0
        });
      } else if (agent === 'gemini') {
        if (event.type !== 'gemini' || !event.tokens) return;
        const t = event.tokens;
        const usage = gemini({ model: { tokens: {
          prompt: t.input, candidates: t.output, thoughts: t.thoughts,
          tool: t.tool, cached: t.cached, total: t.total
        } } });
        rows.push({ ...snapshot(identifier(event.id), event.timestamp, usage),
          project, sid: identifier(session || fallback || event.id), model: knownModel('Gemini CLI', event.model) });
      }
    }

    function accept(event) {
      try { visit(event); } catch { rejected++; }
    }

    if (agent === 'gemini') {
      let document;
      try { document = JSON.parse(source); } catch { /* JSONL below */ }
      if (Array.isArray(document?.messages)) {
        session = document.sessionId;
        project = projectKey(document.cwd,document.projectHash,identifier);
        document.messages.forEach(accept);
        return { rows, rejected };
      }
    }
    for (const line of source.split('\n')) {
      if (!line.trim()) continue;
      try { accept(JSON.parse(line)); } catch { rejected++; }
    }
    // A cumulative Codex snapshot cannot safely be assigned to the last model.
    if (mixed) for (const row of rows) row.model = null;
    return { rows, rejected, context };
  }

  return readSession;
}

if (typeof module !== 'undefined') {
  module.exports = sessionParser;
  module.exports.projectKey = projectKey;
}
