'use strict';

const byId = id => document.getElementById(id);
const format = n => n.toLocaleString('en-US');
let report;
let visible;
let limit;
let revision = 0;

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function show(source, label) {
  const parsed = parseBatch(source);
  if (!parsed.turns.length) {
    const reason = parsed.failed ? parsed.failed + ' failed records.' : 'Choose a supported CLI export.';
    byId('notice').textContent = 'No valid usage records. ' + reason + (report ? ' Previous view retained.' : '');
    return;
  }
  byId('notice').textContent = '';
  report = parsed;
  byId('chart').hidden = byId('provider').hidden = byId('clear').hidden = byId('totals').hidden = false;
  report.turns.forEach((turn, index) => { turn.number = index + 1; });
  const { turns, skipped, failed } = report;
  const status = [label, turns.length + (turns.length === 1 ? ' record' : ' records')];
  if (failed) status.push(failed + ' failed');
  if (skipped) status.push(skipped + (skipped === 1 ? ' invalid record' : ' invalid records'));
  if (report.duplicates) status.push('Duplicate files ignored: ' + report.duplicates);
  if (report.empty) status.push('Files without usage: ' + report.empty);
  byId('status').textContent = status.join('  ·  ');
  const providers = [...new Set(turns.map(t => t.provider))];
  const select = byId('provider');
  select.replaceChildren(element('option', 'All agents'), ...providers.map(name => {
    const subtotal = turns.reduce((sum, t) => sum + (t.provider === name ? t.total : 0), 0);
    const option = element('option', name + ' · ' + format(subtotal));
    option.value = name;
    return option;
  }));
  select.selectedIndex = 0;
  filterReport();
}

function filterReport() {
  limit = 50;
  const select = byId('provider');
  visible = report.turns.filter(t => !select.selectedIndex || t.provider === select.value);
  const turns = visible;
  const total = turns.reduce((sum, t) => sum + t.total, 0);
  byId('unknown').hidden = !turns.some(t => t.cached === undefined && t.input);
  const input = turns.reduce((sum, t) => sum + t.input, 0);
  const cached = turns.reduce((sum, t) => sum + (t.cached ?? 0), 0);
  const known = input && turns.every(t => t.cached !== undefined || !t.input);
  const metrics = { 'Total tokens': format(total), Input: format(input),
    Output: format(total - input), 'Cache hit rate': known ? (100 * cached / input).toFixed(1) + '%' : '—' };
  byId('metrics').replaceChildren(...Object.entries(metrics).map(([name, value]) => {
    const card = element('div', name);
    card.append(element('strong', value));
    return card;
  }));
  renderTurns();
}

function renderTurns() {
  const turns = visible.slice();
  if (byId('order').selectedIndex) turns.sort((a, b) => b.total - a.total);
  const peak = turns.reduce((max, t) => Math.max(max, t.total), 1);
  const rows = turns.slice(0, limit).map(t => {
    const row = element('details', '');
    const summary = element('summary', '');
    const bar = element('div', '');
    const parts = t.cached === undefined ? [0, 0, t.output, t.input] :
      [t.input - t.cached, t.cached, t.output, 0];
    parts.forEach(value => {
      const segment = element('span', '');
      segment.style.width = (100 * value / peak) + '%';
      bar.append(segment);
    });
    const detail = 'Input ' + format(t.input) + ', cached ' +
      (t.cached === undefined ? 'unknown' : format(t.cached)) + ', output ' + format(t.output);
    bar.setAttribute('aria-hidden', 'true');
    summary.append(element('span', '#' + t.number + ' ' + t.provider), bar, element('strong', format(t.total)));
    row.append(summary, element('p', detail));
    return row;
  });
  byId('rows').replaceChildren(...rows);
  byId('more').hidden = turns.length <= limit;
}

byId('provider').onchange = filterReport;
byId('order').onchange = renderTurns;
byId('more').onclick = () => { limit += 50; renderTurns(); };
byId('open').onclick = () => byId('file').click();
byId('file').onchange = async event => {
  const files = Array.from(event.target.files);
  if (!files.length) return;
  event.target.value = '';
  const request = ++revision;
  if (files.reduce((bytes, file) => bytes + file.size, 0) > 10 * 1024 ** 2) {
    byId('notice').textContent = 'Selection exceeds 10 MiB.' + (report ? ' Previous view retained.' : '');
    return;
  }
  try {
    const source = await Promise.all(files.map(file => file.text()));
    if (request === revision) show(source, 'Imported data');
  } catch {
    if (request === revision) {
      byId('notice').textContent = 'Cannot read file or token count exceeds safe precision.' + (report ? ' Previous view retained.' : '');
    }
  }
};
byId('clear').onclick = () => {
  revision++;
  report = visible = null;
  for (const id of ['metrics', 'rows', 'provider']) byId(id).replaceChildren();
  byId('chart').hidden = byId('provider').hidden = byId('clear').hidden = byId('totals').hidden = true;
  byId('status').textContent = 'No files selected';
  byId('notice').textContent = '';
  byId('order').selectedIndex = 0;
};
byId('clear').click();
