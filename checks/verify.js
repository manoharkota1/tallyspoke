'use strict';

// Run over HTTP(S) from the project root. Only the checked-in numeric fixtures are used.
const statusLine = document.querySelector('#status');
async function verify(width, files) {
  const frame = document.createElement('iframe');
  frame.width = width;
  frame.height = 1100;
  frame.title = width + ' pixel dashboard';
  const ready = new Promise(resolve => { frame.onload = resolve; });
  frame.src = '../index.html';
  document.body.append(frame);
  await ready;
  const doc = frame.contentDocument;
  const get = selector => doc.querySelector(selector);
  const count = () => doc.querySelectorAll('details').length;
  function check(condition, label) {
    if (!condition) throw new Error(width + ' px: ' + label);
    const row = document.createElement('li');
    row.textContent = width + ' px · ' + label;
    document.querySelector('ol').append(row);
  }
  async function load(items) {
    const transfer = new DataTransfer();
    items.forEach(file => transfer.items.add(file));
    const input = get('#file');
    input.files = transfer.files;
    await input.onchange({ target: input });
  }
  check(count() === 0 && doc.documentElement.scrollWidth <= width, 'Empty report fits viewport');
  await load(files);
  get('#order').selectedIndex = 1;
  get('#order').dispatchEvent(new Event('change'));
  get('summary').click();
  check(get('details').open && get('details p').textContent.includes('142,748'), 'Sort and expand');
  await load([...files, files[0]]);
  check(count() === 3 && get('#metrics').textContent.includes('200,032'), 'Mixed import and duplicate suppression');
  for (const [name, total] of [['Claude Code','33,879'], ['Gemini CLI','146,538'], ['Codex','19,615']]) {
    get('#provider').value = name;
    get('#provider').dispatchEvent(new Event('change'));
    check(count() === 1 && get('#metrics').textContent.includes(total), name + ' total');
  }
  await load([new File(['{}'], 'invalid.json')]);
  check(get('#notice').textContent && count() === 1, 'Invalid import preserves report');
  const line = (await files[0].text()).trim() + '\n';
  await load([new File([line.repeat(51)], 'large.jsonl')]);
  check(count() === 50, 'First page');
  get('#more').click();
  check(count() === 51, 'Last page');
  get('#clear').click();
  check(count() === 0 && doc.documentElement.scrollWidth <= width, 'Reset and layout');
}

async function run() {
  const files = await Promise.all(['codex.jsonl','claude.json','gemini.json'].map(async name => {
    const response = await fetch('../examples/' + name);
    if (!response.ok) throw new Error('Fixture unavailable: ' + name);
    return new File([await response.text()], name);
  }));
  for (const width of [360, 1280]) await verify(width, files);
  if (new URLSearchParams(location.search).has('history')) {
    for (const width of [360, 1280]) await verifyHistory(width);
  }
  statusLine.textContent = document.querySelectorAll('li').length + ' checks passed';
}
run().catch(error => { statusLine.textContent = 'Failed: ' + error.message; });

async function verifyHistory(width) {
  const frame = document.createElement('iframe');
  frame.width = width;
  frame.height = 1500;
  frame.title = width + ' pixel history';
  const ready = new Promise(resolve => { frame.onload = resolve; });
  frame.src = '../history.html';
  document.body.append(frame);
  await ready;
  const doc = frame.contentDocument;
  const get = selector => doc.querySelector(selector);
  function check(condition, label) {
    if (!condition) throw new Error(width + ' px: ' + label);
    const li = document.createElement('li');
    li.textContent = width + ' px · ' + label;
    document.querySelector('ol').append(li);
  }
  check(!get('#landing').hidden && !get('#days rect') && doc.documentElement.scrollWidth <= width, 'Empty start');
  const input = get('#transcripts');
  const transfer = new DataTransfer();
  for (const [index,agent] of ['codex','claude','gemini'].entries()) {
    const timestamp = new Date().toISOString();
    const events = [
      [{type:'session_meta',payload:{id:'test',cwd:'/private/a'}},{type:'turn_context',payload:{model:'gpt-5.4'}},
       {type:'event_msg',timestamp,payload:{type:'token_count',info:{total_token_usage:{input_tokens:100000,cached_input_tokens:500,output_tokens:2000}}}}],
      [{type:'assistant',cwd:'/private/b',timestamp,message:{id:'a',model:'claude-sonnet-4-6',usage:{input_tokens:150,cache_read_input_tokens:2,output_tokens:40}}}],
      [{type:'gemini',timestamp,id:'b',model:'gemini-3-flash-preview',tokens:{input:50,output:10,cached:0,total:60}}]
    ][index];
    transfer.items.add(new File([events.map(e=>JSON.stringify(e)).join('\n')],agent+'.jsonl'));
  }
  input.files = transfer.files;
  await input.onchange();
  get('#range').value='7';
  get('#range').dispatchEvent(new Event('change'));
  check(doc.documentElement.scrollWidth <= width && get('#days rect'), 'History fits viewport');
  const segments = [...doc.querySelectorAll('#days details:first-child rect')];
  check(new Set(segments.map(el => getComputedStyle(el).fill)).size === 3, 'Three distinct agent colors');
  get('#days summary').click();
  check(doc.querySelectorAll('#days details[open] .line').length === 3 && doc.documentElement.scrollWidth <= width, 'Expanded daily breakdown');
  get('#agent').value = 'Claude Code';
  get('#agent').dispatchEvent(new Event('change'));
  check(get('#days rect.claude') && !get('#days rect.codex') && !get('#days rect.gemini'), 'Agent filter preserves color');
  get('#agent').value = '';
  get('#agent').dispatchEvent(new Event('change'));

  async function navigate(page) {
    const ready = new Promise(resolve => frame.contentWindow.addEventListener('hashchange',resolve,{once:true}));
    frame.contentWindow.location.hash = page;
    await ready;
  }
  get('#switch').click();
  check(get('#dayChart .series').children.length === 7, 'Seven daily bars');
  get('#switch').click();
  await navigate('analytics');
  check(get('#project').options.length === 4 && get('#projectList').children.length === 3, 'Two projects and unassigned usage');
  get('#projectList button').click();
  check(get('#modelList').children.length === 1 && get('#metrics strong').textContent === '102,000', 'Project isolates usage and models');
  get('#alias').value = 'Local label';
  get('#aliasForm').requestSubmit();
  check(get('#projectList').textContent.includes('Local label') && !get('#projectList').textContent.includes('/private/'), 'Temporary project label');
  get('#projectList button').click();
  check(get('#modelList').children.length === 3 && get('#advice').textContent.includes('Peak UTC day'), 'Unfiltered model comparison and peak');

  check(doc.querySelectorAll('#heat button').length===365 && doc.documentElement.scrollWidth<=width, 'Activity calendar and layout');
  get('#range').value='24h';
  get('#range').dispatchEvent(new Event('change'));
  check(get('#timeline .series').children.length===24, 'Hourly timeline');
  get('#range').value='7';
  get('#range').dispatchEvent(new Event('change'));
  await navigate('sessions');
  check(get('#sessionList details') && doc.documentElement.scrollWidth<=width, 'Session list');
  await navigate('costs');
  get('#edit').click();
  get('#budget').value='0.01';
  get('#limit').requestSubmit();
  check(get('#alert').textContent.includes('Budget reached') && doc.documentElement.scrollWidth<=width, 'Budget editor and warning');
  await navigate('settings');
  check(!get('#preferences').hidden && doc.documentElement.scrollWidth<=width, 'Settings layout');
  await navigate('overview');
  get('#commands').click();
  check(get('#palette').open && get('#matches button'), 'Command palette');
  get('#palette').close();
  get('#export').click();
  check(get('#downloads').open && get('#csv') && get('#png'), 'Export choices');
  const canvas = get('#preview');
  const dialog = get('#downloads');
  const initial = canvas.toDataURL();
  check([...dialog.querySelectorAll('input,button')].every(control => {
    const box = control.getBoundingClientRect();
    return doc.elementFromPoint(box.x + box.width / 2,box.y + box.height / 2) === control;
  }), 'Export controls are unobstructed');
  check(canvas.width === 1200 && canvas.height === 630 && dialog.scrollWidth <= dialog.clientWidth &&
    canvas.getBoundingClientRect().width <= width, 'Card preview fits dialog');
  check(!/Codex|USD|\$|UTC/.test(get('#scope').textContent) &&
    get('#scope').textContent === canvas.getAttribute('aria-label'), 'Private preview and text equivalent');
  for (const id of ['shareCost','shareDates','shareAgents']) get('#'+id).click();
  const expanded = get('#scope').textContent;
  check(expanded.includes('Codex') && expanded.includes('UTC') && expanded.includes('$') &&
    initial !== canvas.toDataURL(), 'Opt-in details redraw the PNG');
  dialog.close();
  get('#export').click();
  check(canvas.toDataURL() === initial && !get('#shareCost').checked, 'Reopening resets sharing options');
  dialog.close();
  get('#noKeys').checked = true;
  doc.body.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown',{key:'e',bubbles:true}));
  check(!dialog.open, 'Single-key shortcuts can be disabled');
}
