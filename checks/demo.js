'use strict';

// Included only by the documentation build. Use minutes relative to UTC midnight
// so the seven-day view has the same totals whenever the demo is opened.
function demoHistory(now) {
  const rows = [];
  const providers = [
    ['Codex', 'gpt-5.4', 64],
    ['Claude Code', 'claude-sonnet-4-6', 42],
    ['Gemini CLI', 'gemini-3-flash-preview', 24]
  ];
  const midnight = Math.floor(now / 86400000) * 86400000;
  for (let day = 0; day < 28; day++) {
    for (const [i, [provider, model, scale]] of providers.entries()) {
      const time = midnight - day * 86400000 + (day ? (9 + i * 3) * 3600000 : 0);
      const units = scale * (3 + ((day + 2) * (i + 3) + i) % 11);
      rows.push({
        time, day:new Date(time).toISOString().slice(0,10), provider, model,
        sid:'demo-' + day + '-' + i, project:'00000' + (1 + (day + i) % 3),
        input:units * 100, cached:units * 60, output:units * 10
      });
    }
  }
  const context = { time:midnight, used:76800, limit:128000, model:'gpt-5.4', project:rows[0].project };
  return { rows, updated:now, budget:0, stats:{ files:0, unmatched:0, context } };
}

async function startImport() {
  get('imports').textContent = 'Reset demo';
  get('imports').onclick = () => location.reload();
  get('source').textContent = 'Generated activity for this demo. No session files are read.';
  get('report').hidden = false;
  document.body.classList.remove('waiting');
  await update(demoHistory(Date.now()));
  get('state').textContent = 'Demo';
  get('status').textContent = 'Generated usage · 28 days · 3 projects';
}

if (typeof module !== 'undefined') module.exports = { demoHistory };
