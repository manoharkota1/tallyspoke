const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { parseBatch } = require('../usage');

// Exercise event handlers without depending on a browser or external DOM package.
function node() {
  return {
    style: {}, children: [], setAttribute() {},
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
    click() { this.onclick(); }
  };
}

test('empty state, import, size guard and reset', async () => {
  const ui = {};
  const document = { createElement: node, getElementById: id => ui[id] ??= node() };
  runInNewContext(readFileSync(require.resolve('../app.js'), 'utf8'), { document, parseBatch, showContext() {} });
  assert.equal(ui.rows.children.length, 0);
  assert.equal(ui.chart.hidden, true);
  const data = '{"type":"turn.completed","usage":{"input_tokens":24763,"cached_input_tokens":24448,"output_tokens":122,"reasoning_output_tokens":0}}';
  const load = file => ui.file.onchange({ target: { files: [file] } });
  await load({ size: data.length + 2, text: async () => data + '\n{' });
  assert.equal(ui.metrics.children[0].children[0].textContent, '24,885');
  assert.match(ui.status.textContent, /1 invalid/);
  await load({ size: 11 * 1024 ** 2 });
  assert.equal(ui.rows.children.length, 1);
  assert.match(ui.notice.textContent, /10 MiB/);
  await load({ size: 2, text: async () => '{}' });
  assert.match(ui.notice.textContent, /No valid/);
  assert.equal(ui.metrics.children[0].children[0].textContent, '24,885');
  let finish;
  const pending = load({ size: 100, text: () => new Promise(resolve => { finish = resolve; }) });
  ui.clear.click();
  finish(data);
  await pending;
  assert.equal(ui.notice.textContent, '');
  ui.clear.click();
  assert.equal(ui.rows.children.length, 0);
});
