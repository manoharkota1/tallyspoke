'use strict';

const get = id => document.getElementById(id);
const fmt = n => n.toLocaleString('en-US');
const portable = document.documentElement.hasAttribute('data-portable');
let snapshot;
let paused = false;
let loading = false;
let dayLimit = 60;
let budget;

function money(nanos) {
  const value = Math.abs(nanos) / 1e9;
  const text = value > 0 && value < 0.01 ? '<$0.01' : '$' + value.toFixed(2);
  return (nanos < 0 ? '−' : '') + text;
}

function showBudget() {
  if (!snapshot) return;
  const month = monthBudget(snapshot.rows, snapshot.updated, budget);
  const bar = get('bar');
  bar.hidden = !budget;
  bar.value = Math.min(month.ratio, 1);
  bar.dataset.level = month.level;
  const message = [month.month + ' UTC'];
  if (budget) {
    if (month.level === 'reached') message.push('Budget reached');
    else if (month.level === 'warning') message.push('Approaching budget');
    message.push(Math.floor(month.ratio * 100) + '% used');
  }
  message.push(money(month.cost) + (budget ? ' of ' + money(Math.round(budget * 1e9)) : ' estimated this month'));
  if (month.excluded) message.push(fmt(month.excluded) + ' tokens excluded from alerts');
  const projection = monthProjection(snapshot.updated,month.cost);
  const left = Math.round(budget * 1e9) - month.cost;
  get('forecast').textContent = [
    budget ? money(Math.abs(left)) + (left < 0 ? ' over budget' : ' remaining') : 'No limit set',
    projection !== null && !month.excluded ? money(projection) + ' projected at current pace' : 'Forecast unavailable'
  ].join(' · ');
  get('alert').textContent = message.join(' · ');
}

get('limit').onsubmit = event => {
  event.preventDefault();
  budget = Number(get('budget').value);
  closeBudget();
  showBudget();
};

function showCosts(rows) {
  const { cost, saved, priced, excluded } = spending(rows);
  const metrics = {
    'Selected period': priced ? money(cost) : '—',
    [saved < 0 ? 'Net cache overhead' : 'Net cache savings']: priced ? money(Math.abs(saved)) : '—',
    'Priced tokens': fmt(priced)
  };
  get('amounts').replaceChildren(...Object.entries(metrics).map(([label, amount]) => {
    const card = element('div', label);
    card.append(element('strong', amount));
    return card;
  }));
  get('coverage').textContent = excluded ?
    fmt(excluded) + ' tokens excluded. Model or cache information missing or unsupported.' :
    (priced ? 'All selected tokens priced.' : 'No usage in this period.');
  showBudget();
}

function element(tag, label) {
  const node = document.createElement(tag);
  node.textContent = label;
  return node;
}

const agents = new Map([['Codex', 'codex'], ['Claude Code', 'claude'], ['Gemini CLI', 'gemini']]);

// Every row uses the same peak. Each segment represents an absolute token count.
function dailyBar(items, peak) {
  const svg = name => document.createElementNS('http://www.w3.org/2000/svg', name);
  const bar = svg('svg');
  bar.setAttribute('role', 'img');
  const labels = [];
  let offset = 0;
  for (const [name, id] of agents) {
    const count = total(items.filter(row => row.provider === name));
    if (!count) continue;
    const label = name + ' · ' + fmt(count) + ' tokens';
    labels.push(label);
    const rect = svg('rect');
    rect.setAttribute('class', id);
    rect.setAttribute('x', 100 * offset / peak + '%');
    rect.setAttribute('width', 100 * count / peak + '%');
    rect.setAttribute('height', '100%');
    const title = svg('title');
    title.textContent = label;
    rect.append(title);
    rect.onpointermove = event => {
      const tip = get('tip');
      tip.textContent = label;
      tip.hidden = false;
      tip.style.left = Math.max(4, Math.min(innerWidth - tip.offsetWidth - 6, event.clientX+12)) + 'px';
      tip.style.top = (event.clientY-42) + 'px';
    };
    rect.onpointerleave = () => get('tip').hidden = true;
    bar.append(rect);
    offset += count;
  }
  bar.setAttribute('aria-label', labels.join(', '));
  return bar;
}

function render() {
  if (!snapshot) return;
  page = Object.hasOwn(pages,location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  get('title').textContent = pages[page];
  document.title = pages[page] + ' · Tallyspoke';
  document.body.dataset.page = page;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const agent = get('agent').value;
  const project = get('project').value;
  const rowsAll = snapshot.rows.filter(row => (!agent || row.provider === agent) &&
    (!project || projectOf(row) === project));
  const range = get('range').value;
  get('dates').hidden = range !== 'custom' || page === 'settings';
  try {
    selection = period(rowsAll,snapshot.updated,range,get('from').value,get('to').value);
    get('dateError').textContent = '';
    get('export').disabled = false;
  } catch (error) {
    get('dateError').textContent = error.message + ' Showing the previous period.';
    get('export').disabled = true;
    if (!selection) return;
  }
  const rows = selection.current;
  get('status').title = new Date(snapshot.updated).toLocaleString();
  const context = snapshot.stats.context;
  const show = context && (!project || projectOf(context) === project) && (!agent || agent === 'Codex') && page === 'overview';
  showContext(show ? { ...context, caption: (context.model || 'Codex') + ' · ' +
    (new Date(context.time).toLocaleString()) } : null);
  get('summary').hidden = ['settings','sessions'].includes(page);
  get('comparison').hidden = page === 'settings';
  get('insights').hidden = page !== 'analytics';
  get('projects').hidden = get('review').hidden = get('models').hidden = !['costs','analytics'].includes(page);
  get('preferences').hidden = page !== 'settings';
  get('sessionPanel').hidden = page !== 'sessions';
  get('panels').hidden = !['overview','costs'].includes(page);
  get('activity').hidden = page !== 'overview';
  if (page === 'settings') return;
  metrics(selection);
  if (page === 'sessions') return sessionView(rows);
  if (page === 'analytics') {
    chart(get('timeline'),selection.series,get('measure').value);
    heatmap(rowsAll);
    return models(selection);
  }
  showCosts(rows);
  if (page === 'costs') return models(selection);
  const days = groups(rows,r=>r.day);
  const dailyStats = spending(rows);
  get('sumrow').replaceChildren(element('b','Total'),element('strong',fmt(total(rows))),element('span',priceLabel(dailyStats)));
  get('sumrow').hidden = !days.size;
  if (dailyChart) chart(get('dayChart'),selection.series,'Tokens');
  const ordered = Array.from(days, ([day,items]) => ({
    day, items, tokens:total(items), date:Date.parse(day), stats:spending(items)
  }));
  ordered.sort((a,b) => {
    if (sort !== 'cost') return direction * (a[sort]-b[sort]);
    if (!!a.stats.priced !== !!b.stats.priced) return a.stats.priced ? -1 : 1;
    return direction * (a.stats.cost-b.stats.cost);
  });
  get('moreDays').hidden = dailyChart || dayLimit >= ordered.length;
  get('moreDays').textContent = 'Show more days (' + Math.max(0,ordered.length-dayLimit) + ' remaining)';
  const expanded = new Set([...document.querySelectorAll('#days details[open]')].map(d => d.dataset.day));
  const peak = ordered.reduce((n, item) => Math.max(n, item.tokens), 1);
  get('empty').hidden = days.size > 0;
  get('partial').hidden = !dailyStats.excluded;
  get('agents').replaceChildren(...Array.from(agents).filter(([name]) =>
    rows.some(row => row.provider === name)).map(([name, id]) => {
    const label = element('li', name);
    label.className = id;
    return label;
  }));
  get('days').replaceChildren(...ordered.slice(0,dayLimit).map(({day, items, tokens, stats}) => {
    const detail = document.createElement('details');
    detail.dataset.day = day;
    detail.open = expanded.has(day);
    const summary = document.createElement('summary');
    const bar = dailyBar(items, peak);
    const cost = priceLabel(stats);
    const today = day === iso(snapshot.updated);
    const date = element('time',today ? 'Today' : shortDate.format(new Date(day)));
    date.title = day;
    date.setAttribute('aria-label',today ? 'Today, '+day : day);
    if (today) detail.className = 'today';
    date.dateTime = day;
    summary.append(date, bar, element('strong', fmt(tokens)), element('span', cost));
    detail.append(summary);
    for (const records of groups(items,r=>r.provider+'/'+r.model).values()) {
      const row = { ...records[0], input:sum(records,'input'),output:sum(records,'output'),
        cached:records.some(r=>r.cached == null) ? null : sum(records,'cached') };
      const cached = row.cached === null ? 'unknown' : fmt(row.cached);
      const charge = spending(records);
      const model = row.model || 'Unknown model';
      const line = element('div', '');
      line.className = 'line ' + agents.get(row.provider);
      line.append(element('b', row.provider), element('span', model),
        element('strong', charge.priced ? priceLabel(charge) : 'Unpriced'),
        element('p', fmt(row.input) + ' input · ' + cached + ' cached · ' + fmt(row.output) + ' output'));
      detail.append(line);
    }
    return detail;
  }));
}

function setupGuidance({ rows, stats }) {
  const panel = get('setup');
  panel.hidden = portable || rows.length > 0;
  if (panel.hidden) return;
  let title = 'Waiting for your first session';
  let hint = 'Complete a turn in your coding CLI. This dashboard checks for new files every five seconds.';
  if (stats.unavailable) {
    title = 'Some session files are inaccessible';
    hint = 'Check folder permissions and the 128 MiB per-file limit. The monitor will retry automatically.';
  } else if (stats.files) {
    title = 'No usage counts found yet';
    hint = 'Finish a turn and check that you selected session transcripts. For summary exports, choose Import.';
  }
  if (get('setupTitle').textContent !== title) {
    get('setupTitle').textContent = title;
    get('setupHint').textContent = hint;
  }
}

async function update(imported) {
  if (paused || loading) return;
  loading = true;
  try {
    const next = imported || await loadSnapshot();
    if (paused) return;
    const changed = !snapshot || (get('range').value === '24h' && Math.floor((snapshot?.updated || 0)/60000) !== Math.floor(next.updated/60000)) ||
      snapshot?.rows !== next.rows ||
      JSON.stringify(snapshot?.stats.context) !== JSON.stringify(next.stats.context) ||
      iso(snapshot.updated) !== iso(next.updated);
    if (budget === undefined) {
      budget = next.budget || 0;
      get('budget').value = budget || '';
    }
    if (!snapshot) {
      get('from').value = iso(next.updated - 6 * DAY);
      get('to').value = iso(next.updated);
    }
    const rowsChanged = snapshot?.rows !== next.rows;
    const minuteChanged = Math.floor((snapshot?.updated || 0)/60000) !== Math.floor(next.updated/60000);
    snapshot = next;
    setupGuidance(next);
    if (rowsChanged) projectOptions(next.rows);
    const { files, unmatched, rejected, unavailable } = next.stats;
    get('state').textContent = portable ? 'File import' : 'Local · ' + new Date(next.updated).toLocaleTimeString();
    get('status').textContent = files + ' files scanned · ' + unmatched + ' without usable counts';
    get('notice').textContent = rejected || unavailable ?
      rejected + ' unreadable records · ' + unavailable + ' inaccessible or oversized paths' : '';
    if (changed || get('state').dataset.offline) render();
    else if (minuteChanged && (page === 'overview' || page === 'costs')) showBudget();
    delete get('state').dataset.offline;
  } catch (error) {
    if (paused) return;
    console.error(error);
    get('setup').hidden = true;
    get('state').dataset.offline = 'true';
    get('state').textContent = 'Disconnected';
    get('notice').textContent = 'Connection lost. Check the terminal and reopen the latest dashboard URL if the monitor restarted.';
  } finally { loading = false; }
}

get('skip').onclick = event => {
  event.preventDefault();
  get('title').focus();
};
get('aliasForm').onsubmit = renameProject;
get('range').onchange = get('agent').onchange = get('project').onchange = () => {
  dayLimit = 60;
  sessionCount = 25;
  render();
};
get('pause').onclick = () => {
  paused = !paused;
  get('state').classList.toggle('paused',paused);
  get('pause').textContent = paused ? 'Resume view' : 'Pause view';
  if (paused) get('state').textContent = 'Paused';
  else update();
};
async function loadSnapshot() {
  const headers = snapshot?.revision ? { 'X-Tallyspoke-Revision':snapshot.revision } : {};
  const response = await fetch('daily', { cache:'no-store', headers, signal:AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('Monitor unavailable');
  const next = await response.json();
  if (next.rows === undefined && snapshot?.revision && next.revision === snapshot.revision) {
    next.rows = snapshot.rows;
  }
  if (!Array.isArray(next.rows)) throw new Error('Missing monitor history');
  return next;
}

function closeBudget() {
  get('limit').hidden = true;
  get('edit').hidden = false;
  get('edit').focus();
}
get('edit').onclick = () => {
  get('edit').hidden = true;
  get('limit').hidden = false;
  get('budget').value = budget || '';
  get('budget').focus();
};
get('cancel').onclick = closeBudget;
get('switch').onclick = () => {
  dailyChart = !dailyChart;
  get('switch').textContent = dailyChart ? 'Table' : 'Chart';
  get('days').hidden = get('sortHead').hidden = dailyChart;
  get('dayChart').hidden = !dailyChart;
  render();
};
const sortButtons = document.querySelectorAll('[data-sort]');
for (const button of sortButtons) button.onclick = () => {
  direction = sort === button.dataset.sort ? -direction : -1;
  sort = button.dataset.sort;
  for (const item of sortButtons) {
    item.setAttribute('aria-pressed', String(item === button));
    item.textContent = item.dataset.sort + (item===button ? direction===1 ? ' ↑' : ' ↓' : '');
  }
  render();
};
for (const name of ['projectSort','modelSort','measure','heatMetric','sessionSort','from','to']) get(name).onchange = render;
get('moreDays').onclick = () => {
  const start = dayLimit;
  dayLimit += 60;
  render();
  get('days').children[start]?.querySelector('summary').focus();
};
get('moreSessions').onclick = () => {sessionCount += 25; sessionView(selection.current);};
get('source').textContent = portable ? 'Session files are processed in this tab. Reload to clear them.' :
  'Local SQLite history. Only folders selected when starting the collector are scanned. Stop it with Ctrl+C.';
const prefs = ['density','motion','privacy','noKeys'];
function preferences() {
  document.body.classList.toggle('compact',get('density').value==='Compact');
  document.body.classList.toggle('still',get('motion').checked);
}
for (const id of prefs) {
  const control = get(id);
  const prop = id === 'density' ? 'value' : 'checked';
  try {
    const saved = localStorage.getItem('tallyspoke.'+id);
    if (saved !== null) control[prop] = JSON.parse(saved);
  } catch {}
  control.onchange = () => {
    preferences();
    try { localStorage.setItem('tallyspoke.'+id,JSON.stringify(control[prop])); } catch {}
  };
}
preferences();
get('export').onclick = () => { if (selection) exportData(); };
get('imports').onclick = () => location.assign(portable ? 'index.html' : 'import.html');
const commands = [
  ...Object.entries(pages).map(([id,name])=>[name,()=>location.hash=id]),
  ...['',...agents.keys()].map(name=>['Filter · '+(name || 'All agents'),()=>{
    get('agent').value = name;
    if (page==='settings') location.hash='overview';
    render();
  }]),
  ['Import files',()=>get('imports').click()],['Export CSV or PNG',()=>get('export').click()],
  ['Edit monthly budget',()=>{ location.hash='costs'; render(); get('edit').click(); }]
];
function matches() {
  const choices = commands.filter(([name]) => name.toLowerCase().includes(get('query').value.trim().toLowerCase()));
  get('matches').replaceChildren(...choices.map(([name,fn])=>{
    const button = element('button',name);
    button.onclick = () => { get('palette').close(); fn(); };
    return button;
  }));
  if (!choices.length) get('matches').textContent='No matching commands';
}
get('commands').onclick = () => {
  get('query').value=''; matches(); get('palette').showModal(); get('query').focus();
};
get('query').oninput = matches;
get('query').onkeydown = e => {
  if (e.key==='Enter') get('matches').querySelector('button')?.click();
  if (e.key==='ArrowDown') {
    e.preventDefault();
    get('matches').querySelector('button')?.focus();
  }
};
get('matches').onkeydown = event => {
  if (!['ArrowUp','ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const button = event.target;
  if (event.key === 'ArrowUp') (button.previousElementSibling || get('query')).focus();
  else button.nextElementSibling?.focus();
};
document.addEventListener('keydown',e=>{
  if (portable && get('report').hidden) return;
  if (document.querySelector('dialog[open]') || e.defaultPrevented) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='k') {
    e.preventDefault(); get('commands').click(); return;
  }
  if (get('noKeys').checked || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (/^[1-5]$/.test(e.key)) location.hash=Object.keys(pages)[Number(e.key)-1];
  if (e.key==='e') get('export').click();
  if (e.key==='i') get('imports').click();
});
window.addEventListener('hashchange',()=>{
  render();
  if (snapshot) get('title').focus({preventScroll:true});
  window.scrollTo(0,0);
});
get('metrics').onclick = event=>{
  const value = event.target.closest('strong');
  if (value) copyText(value.textContent);
};
if (portable) {
  startImport();
} else {
  update();
  setInterval(update, 5000);
}
