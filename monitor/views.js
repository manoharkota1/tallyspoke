'use strict';

const pages = { overview: 'Overview', sessions: 'Sessions', analytics: 'Analytics', costs: 'Costs', settings: 'Settings' };
const shortDate = new Intl.DateTimeFormat('en-US', { timeZone:'UTC', month:'short', day:'numeric', weekday:'short' });
let page, selection, sessionCount = 25, dailyChart = false;
let sort = 'date', direction = -1;

function spark(values) {
  const graph = document.createElementNS('http://www.w3.org/2000/svg','svg');
  graph.setAttribute('viewBox','0 0 100 28');
  graph.setAttribute('aria-hidden','true');
  const line = document.createElementNS(graph.namespaceURI,'polyline');
  const peak = Math.max(1,...values);
  line.setAttribute('points', values.map((n,i) => (i * 100 / Math.max(1,values.length-1)) + ',' + (26 - n * 24 / peak)).join(' '));
  graph.append(line);
  return graph;
}

function metrics(data) {
  const values = summaries(data.current);
  const previous = summaries(data.previous);
  const series = data.series.map(bin => summaries(bin.rows));
  get('metrics').replaceChildren(...['Total tokens','Input','Output','Active days'].map((name,i) => {
    const card = element('div',name);
    const value = element('strong',fmt(values[i]));
    value.tabIndex = 0;
    value.setAttribute('role','button');
    value.setAttribute('aria-label','Copy ' + name + ' ' + fmt(values[i]));
    value.title = 'Copy ' + name.toLowerCase();
    value.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        value.click();
      }
    };
    card.append(value);
    if (series.length > 1) card.append(spark(series.map(row => row[i])));
    if (data.comparable && previous[i]) {
      const percent = (values[i] / previous[i] - 1) * 100;
      const change = element('small', (percent > 0 ? '+' : '') + percent.toFixed(1) + '%');
      change.className = percent < 0 ? 'down' : 'up';
      card.append(change);
    }
    return card;
  }));
  const label = data.hourly ? 'Last 24 hours' : iso(data.start) + ' – ' + iso(data.end-1);
  get('comparison').textContent = label + ' UTC' + (data.comparable ?
    ' · Compared with the preceding ' + (data.hourly ? '24 hours' : data.series.length + ' days') : '') +
    (data.undated ? ' · Legacy daily counts without timestamps excluded' : '');
}

function valueFor(rows, metric) {
  if (metric === 'Cost') {
    const s = spending(rows);
    return s.excluded && !s.priced ? null : s.cost;
  }
  if (metric === 'Sessions') return rows.length && !rows.some(r => r.sid) ? null : sessions(rows).size;
  return total(rows);
}
function display(value, metric) {
  return value === null ? 'Unavailable' : metric === 'Cost' ? money(value) : fmt(value) + ' ' + metric.toLowerCase();
}

function chart(target, bins, metric) {
  const values = bins.map(bin => valueFor(bin.rows,metric));
  const peak = Math.max(1,...values);
  const bars = element('div','');
  bars.className = 'series';
  const label = element('p','');
  const describe = (bin,i) => new Date(bin.time).toISOString().slice(0,selection.hourly ? 16 : 10).replace('T',' ') +
    ' UTC · ' + display(values[i],metric) + (metric === 'Cost' && spending(bin.rows).excluded ? ' · Partial coverage' : '');
  const axes = element('div','');
  axes.className = 'axis';
  const tick = t => new Date(t).toISOString().slice(selection.hourly ? 11 : 0, selection.hourly ? 16 : 10);
  axes.append(element('span',tick(bins[0].time)),element('span',tick(bins.at(-1).time)));
  bins.forEach((bin,i) => {
    const bar = element('button','');
    bar.setAttribute('aria-label',describe(bin,i));
    const fill = element('i','');
    fill.style.height = (100 * (values[i] || 0) / peak) + '%';
    if (values[i]) fill.className = 'filled';
    bar.append(fill);
    bar.onmouseenter = bar.onfocus = bar.onclick = () => {
      label.textContent = describe(bin,i);
      bars.querySelector('.selected')?.classList.remove('selected');
      bar.classList.add('selected');
    };
    bars.append(bar);
  });
  keyboardGrid(bars,1);
  label.textContent = describe(bins.at(-1),bins.length-1);
  target.replaceChildren(bars,axes,label);
}

function keyboardGrid(grid, stride) {
  const cells = [...grid.querySelectorAll('button')];
  cells.forEach((cell,index) => {
    cell.tabIndex = index === cells.length - 1 ? 0 : -1;
    cell.onkeydown = event => {
      const offset = { ArrowLeft:-stride, ArrowRight:stride, ArrowUp:-1, ArrowDown:1,
        Home:-index, End:cells.length - 1 - index }[event.key];
      if (offset === undefined) return;
      event.preventDefault();
      const next = cells[index+offset];
      if (!next) return;
      grid.querySelector('[tabindex="0"]').tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    };
  });
}

function heatmap(rows) {
  const metric = get('heatMetric').value;
  const days = groups(rows,r=>r.day);
  const start = Date.parse(iso(snapshot.updated)) - 364 * DAY;
  const cells = Array.from({length:365},(_,i) => {
    const day = iso(start + i * DAY);
    return { day, value:valueFor(days.get(day) || [],metric) };
  });
  const peak = Math.max(1,...cells.map(c=>c.value));
  const grid = get('heat');
  const offset = new Date(start).getUTCDay();
  const nodes = Array.from({length:offset},()=>element('span',''));
  for (const {day,value} of cells) {
    const cell = element('button','');
    cell.dataset.level = value === null ? 'unknown' : String(Math.ceil(4 * value / peak));
    cell.title = day + ' · ' + display(value,metric);
    cell.setAttribute('aria-label',cell.title);
    cell.onfocus = cell.onmouseenter = () => { get('heatInfo').textContent = cell.title; };
    cell.onclick = () => {
      get('from').value = get('to').value = day;
      get('range').value = 'custom';
      render();
      get('title').focus();
      get('title').scrollIntoView();
    };
    nodes.push(cell);
  }
  grid.replaceChildren(...nodes);
  keyboardGrid(grid,7);
  grid.parentElement.scrollLeft = grid.scrollWidth;
  get('heatInfo').textContent = 'Select a day to filter the timeline.';
}

function sessionView(rows) {
  const groupsList = [...sessions(rows).values()].map(items => ({
    items, stamp:items.reduce((t,r)=>Math.max(t,r.time || 0),0), cost:spending(items), tokens:total(items)
  }));
  const index = get('sessionSort').selectedIndex;
  groupsList.sort((a,b)=>index === 1 ? b.tokens-a.tokens : index === 2 ? b.cost.cost-a.cost.cost : b.stamp-a.stamp);
  const missing = rows.filter(r => !r.sid).length;
  get('sessionInfo').textContent = groupsList.length + ' sessions · Selected period only' +
    (missing ? ' · ' + missing + ' records lack session IDs' : '');
  get('sessionList').replaceChildren(...groupsList.slice(0,sessionCount).map(({items,stamp,cost,tokens},i)=>{
    const detail = element('details','');
    const row = items[0];
    const summary = element('summary','');
    const id = get('privacy').checked ? '#' + (i+1) : row.sid.slice(0,8);
    summary.append(element('b',row.provider + ' ' + id),element('time',new Date(stamp).toISOString().slice(0,16).replace('T',' ')),
      element('strong',fmt(tokens)),element('span',priceLabel(cost)));
    detail.append(summary);
    detail.append(element('p',[...new Set(items.map(projectOf))].map(projectLabel).join(' · ')));
    for (const [model,records] of groups(items,r=>r.model || 'Unidentified model')) {
      detail.append(element('p',model + ' · ' + fmt(sum(records,'input')) + ' input · ' +
        fmt(sum(records,'output')) + ' output · ' + priceLabel(spending(records))));
    }
    return detail;
  }));
  get('moreSessions').hidden = groupsList.length <= sessionCount;
}

function priceLabel(stats) {
  return stats.priced ? money(stats.cost) + (stats.excluded ? '*' : '') : '—';
}

const aliases = new Map();

function projectLabel(id) {
  if (id === 'unassigned') return 'Unassigned';
  return aliases.get(id) || 'Project ' + id;
}

function projectOptions(rows) {
  const select = get('project');
  const previous = select.value;
  const ids = [...new Set(rows.map(projectOf))].sort();
  const options = ['', ...ids].map(id => {
    const option = element('option',id ? projectLabel(id) : 'All projects');
    option.value = id;
    return option;
  });
  select.replaceChildren(...options);
  select.value = ids.includes(previous) ? previous : '';
}

function renameProject(event) {
  event.preventDefault();
  const id = get('project').value;
  if (!id || id === 'unassigned') return;
  const name = get('alias').value.trim();
  if (name) aliases.set(id,name);
  else aliases.delete(id);
  projectOptions(snapshot.rows);
  render();
}

function metric(label, value) {
  const cell = element('div','');
  cell.append(element('small',label), element('strong',value));
  return cell;
}

function projectReport(data) {
  const list = breakdown(data,'project',spending,get('projectSort').value);
  const selected = get('project').value;
  const totalTokens = total(data.current);
  get('projectNote').textContent = !list.length ? 'No projects in this period.' :
    'Select a project to filter every view. Bars show its share of selected tokens.';
  get('projectList').replaceChildren(...list.map(item => {
    const line = element('div','');
    const label = element('button',projectLabel(item.name));
    label.onclick = () => {
      get('project').value = selected ? '' : item.name;
      get('project').onchange();
      get('project').focus();
    };
    if (selected) label.textContent += ' ×';
    label.setAttribute('aria-label',selected ? 'Clear project filter' : 'Filter by '+label.textContent);
    const name = element('div','');
    const bar = element('progress','');
    bar.max = totalTokens || 1;
    bar.value = item.tokens;
    bar.setAttribute('aria-label','Share of selected tokens');
    name.append(label,bar);
    line.append(name,metric('Sessions',fmt(item.sessions)),metric('Tokens',fmt(item.tokens)),
      metric('Share',Math.round(100 * item.tokens / (totalTokens || 1))+'%'),
      metric('Estimated',priceLabel(item.stats)));
    return line;
  }));
  get('aliasTools').hidden = !selected || selected === 'unassigned';
  if (document.activeElement !== get('alias')) get('alias').value = aliases.get(selected) || '';
  get('lookup').textContent = (selected && selected !== 'unassigned' ? 'ID '+selected+' · ' : '') + (portable ? 'Project numbers apply to this import only.' :
    'Match a directory ID with node bin/tallyspoke.js project-id DIR.') +
    ' Missing metadata appears as Unassigned. Names stay in this tab.';
}

function models(data) {
  projectReport(data);
  const list = breakdown(data,'model',spending,get('modelSort').value);
  const driver = list.slice().sort((a,b)=>b.delta-a.delta)[0];
  get('driver').textContent = !list.length ? 'No usage in this period.' :
    data.comparable && driver.delta > 0 ? driver.name + ' had the largest increase, up ' + fmt(driver.delta) + ' tokens.' :
    'Compare observed costs and cache reads across the selected sessions.';
  get('modelList').replaceChildren(...list.map(item => {
    const line = element('div','');
    const name = element('div','');
    name.append(element('b',item.name),element('small',fmt(item.input)+' in · '+fmt(item.output)+' out'));
    if (item.delta != null) name.append(element('small',(item.delta > 0 ? '+' : '')+fmt(item.delta)+' vs prior'));
    line.append(name,metric('Tokens',fmt(item.tokens)),
      metric('Cache reads',item.cacheRate == null ? '—' : (item.cacheRate*100).toFixed(1)+'%'),
      metric('Cost / 1M',item.perMillion == null ? '—' : money(item.perMillion)),
      metric('Estimated',priceLabel(item.stats)));
    return line;
  }));
  spendingInsights(data);
}

function spendingInsights(data) {
  const { stats, difference, peak } = spendReview(data,spending);
  const notes = [];
  function add(title,text) {
    const note = element('div','');
    note.append(element('b',title),element('p',text));
    notes.push(note);
  }
  if (!data.current.length) add('No recorded usage','Widen the date range or clear the project filter.');
  if (stats.excluded) add('Pricing gaps',fmt(stats.excluded) +
    ' tokens lack complete pricing. Check the model and cache data before comparing costs.');
  if (difference != null) add('Previous period',difference === 0 ? 'Estimated spend was unchanged.' :
    'Estimated spend was '+money(Math.abs(difference))+(difference > 0 ? ' higher.' : ' lower.'));
  if (peak) {
    add('Peak UTC day',peak.day+' accounted for '+money(peak.cost)+' of priced usage.');
    if (!data.hourly && sessions(data.current).size) {
      const button = element('button','Review '+peak.day+' →');
      button.onclick = () => {
        get('from').value = get('to').value = peak.day;
        get('range').value = 'custom';
        get('sessionSort').selectedIndex = 2;
        location.hash = 'sessions';
      };
      notes.at(-1).append(button);
    }
  }
  if (stats.saved < 0) add('Cache overhead','Writes exceeded read savings by '+money(-stats.saved)+
    ' on priced requests. Check whether cached prompts are reused before expiry.');
  else if (stats.saved > 0) add('Cache savings',money(stats.saved)+
    ' saved on priced requests compared with fresh input. Keep frequently reused prompt prefixes stable.');
  get('advice').replaceChildren(...notes);
  get('inspect').hidden = !sessions(data.current).size;
  get('inspect').onclick = () => {
    get('sessionSort').selectedIndex = stats.priced ? 2 : 1;
    location.hash = 'sessions';
  };
}

function notify(text) {
  get('toast').textContent = text;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(()=>get('toast').textContent='',3600);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); notify('Copied'); }
  catch { window.prompt('Copy this value',text); }
}
function download(blob, extension) {
  if (!blob) return notify('Unable to create export.');
  const a = document.createElement('a');
  a.download = 'tallyspoke-usage.' + extension;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}

function drawCard(canvas, card) {
  const ctx = canvas.getContext('2d');
  function write(text, x, y, size, color = '#f4f3f1', width = 1072) {
    ctx.fillStyle = color;
    ctx.font = '550 ' + size + 'px Geist, sans-serif';
    ctx.fillText(text, x, y, width);
  }
  ctx.fillStyle = '#101011';
  ctx.fillRect(0, 0, 1200, 630);
  const muted = '#c1bec7';
  write('Tallyspoke', 64, 84, 40);
  ctx.textAlign = 'right';
  write(card.source, 1136, 80, 24, muted);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#37353c';
  ctx.fillRect(64, 119, 1072, 2);
  write(card.headline, 64, 248, 92);
  write(card.caption, 64, 312, 28, muted);
  const peak = Math.max(1, ...card.bars.map(b => b.value));
  card.bars.forEach(({ label, color, value, count }, i) => {
    const y = 383 + 68 * i;
    write(label, 64, y, 27, color, 195);
    ctx.fillStyle = '#29282c';
    ctx.fillRect(280, y - 17, 560, 13);
    ctx.fillStyle = color;
    ctx.fillRect(280, y - 17, Math.round(560 * value / peak), 13);
    ctx.textAlign = 'right';
    write(count, 1136, y, 27, '#f4f3f1', 271);
    ctx.textAlign = 'left';
  });
  write(card.footer, 64, 594, 23, muted);
  canvas.setAttribute('aria-label', card.text);
}

function exportData() {
  // Freeze the selection while the live collector continues polling.
  const data = selection;
  const rows = data.current;
  const cost = spending(rows);
  const preview = get('preview');
  const dialog = get('downloads');
  const options = [...dialog.querySelectorAll('input')];
  function refresh() {
    const card = shareCard(data, portable, {
      dates: get('shareDates').checked,
      agents: get('shareAgents').checked,
      cost: get('shareCost').checked
    }, cost.priced ? money(cost.cost) : '', cost.excluded > 0);
    drawCard(preview, card);
    get('scope').textContent = card.text;
  }
  for (const option of options) {
    option.checked = false;
    option.onchange = refresh;
  }
  refresh();
  get('copy').onclick = () => {
    dialog.close();
    copyText(get('scope').textContent);
  };
  get('csv').onclick = () => {
    const lines = ['source,day_utc,agent,model,input,cached,output,estimated_usd'];
    for (const r of rows) {
      const amount = estimate(r);
      lines.push([portable?'import':'local',r.day,r.provider,r.model,r.input,r.cached,r.output,
        amount ? (amount.cost / 1e9).toFixed(9) : ''].join(','));
    }
    download(new Blob([lines.join('\r\n')],{type:'text/csv'}),'csv');
    get('downloads').close();
  };
  get('png').onclick = () => {
    preview.toBlob(blob => download(blob, 'png'));
    dialog.close();
  };
  dialog.showModal();
}
