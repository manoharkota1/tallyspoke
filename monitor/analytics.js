'use strict';

const DAY = 86400000;
const HOUR = DAY / 24;
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const sum = (rows, field) => rows.reduce((n, row) => n + row[field], 0);
const total = rows => sum(rows, 'input') + sum(rows, 'output');

function groups(rows, key) {
  const map = new Map();
  for (const row of rows) {
    const name = key(row);
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(row);
  }
  return map;
}

function period(rows, now, range, from, to) {
  const today = Date.parse(iso(now));
  const hourly = range === '24h';
  const first = rows.reduce((n, r) => Math.min(n, Date.parse(r.day)), today);
  const end = hourly ? now + 1 : (range === 'custom' ? Date.parse(to) : today) + DAY;
  const start = hourly ? end - DAY : range === 'custom' ? Date.parse(from) :
    range === '0' ? first : end - Number(range) * DAY;
  if (!Number.isFinite(start + end) || start >= end || end - start > 36600 * DAY) {
    throw new RangeError('Select a valid start and end date within 100 years.');
  }
  const span = end - start;
  const step = hourly ? HOUR : DAY;
  const stamp = r => hourly ? r.time : Date.parse(r.day);
  const inRange = (a,b) => rows.filter(r => stamp(r) != null && stamp(r) >= a && stamp(r) < b);
  const current = inRange(start, end);
  const previous = inRange(start - span, start);
  const series = Array.from({length: span / step}, (_, i) => ({ time: start + i * step, rows: [] }));
  for (const row of current) series[Math.floor((stamp(row) - start) / step)].rows.push(row);
  const earliest = rows.reduce((min, row) => Math.min(min, stamp(row) ?? Infinity), Infinity);
  return { current, previous, series, start, end, hourly,
    comparable: range !== '0' && earliest <= start - span && previous.length > 0,
    undated: hourly && rows.some(r => r.time == null && r.day >= iso(start) && r.day <= iso(now)) };
}

function summaries(rows) {
  return [total(rows), sum(rows,'input'), sum(rows,'output'), new Set(rows.map(r => r.day)).size];
}

function monthProjection(now, cost) {
  const date = new Date(now);
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  const end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  return now - start >= DAY ? Math.round(cost * (end - start) / (now - start)) : null;
}

function sessions(rows) {
  return groups(rows.filter(r => r.sid), r => r.provider + '/' + r.sid);
}

if (typeof module !== 'undefined') module.exports = { period, summaries, monthProjection, sessions, DAY };

// Only these aggregate fields can reach the share preview or clipboard.
function shareCard(data, portable, options, price, partial) {
  const rows = data.current;
  const format = n => n.toLocaleString('en-US');
  const source = portable ? 'FILE IMPORT' : 'USAGE REPORT';
  const headline = format(total(rows)) + ' tokens';
  const details = [];
  if (options.dates) {
    const date = t => data.hourly ? new Date(t).toISOString().slice(0,16).replace('T',' ') : iso(t);
    details.push(date(data.start) + ' – ' + date(data.end - 1) + ' UTC');
  }
  if (options.cost) {
    details.push(price ? price + (partial ? ' partial estimate' : ' estimated') : 'Cost unavailable');
  }
  const caption = details.join(' · ') || 'Selected usage';
  const bars = [];
  function add(label, value, color) {
    bars.push({ label, value, count:format(value), color });
  }
  if (options.agents) {
    for (const [label,color] of [['Codex','#b094ff'],['Claude Code','#ff737b'],['Gemini CLI','#7bd2ee']]) {
      const value = total(rows.filter(row => row.provider === label));
      if (value) add(label,value,color);
    }
  } else {
    add('Input',sum(rows,'input'),'#b094ff');
    add('Output',sum(rows,'output'),'#ff737b');
  }
  const footer = !rows.length ? 'No recorded usage' : options.cost && price
    ? (partial ? 'Standard API rates · Unpriced tokens excluded' : 'Standard API rates · USD')
    : 'Token counts include cached input';
  const text = [source, headline, caption, ...bars.map(b => b.label + ' ' + b.count), footer].join(' · ');
  return { source, headline, caption, bars, footer, text };
}

if (typeof module !== 'undefined') module.exports.shareCard = shareCard;

// Names stay outside the data model. Project filtering happens after cumulative
// snapshots have been converted into deltas, so changing folders never resets usage.
function projectOf(row) {
  return row.project || 'unassigned';
}

function breakdown(data, by, spend, order = 'cost') {
  const key = by === 'project' ? projectOf : r => r.model || r.provider + ' · unknown model';
  const previous = groups(data.previous, key);
  const result = Array.from(groups(data.current, key), ([name, rows]) => {
    const stats = spend(rows);
    const tokens = total(rows);
    const input = sum(rows,'input');
    const cacheRate = input && rows.every(r => !r.input || r.cached != null)
      ? sum(rows,'cached') / input : null;
    const perMillion = stats.priced && !stats.excluded ? stats.cost / stats.priced * 1e6 : null;
    const delta = data.comparable ? tokens - total(previous.get(name) || []) : null;
    return {name, tokens, input, output:tokens-input, stats, cacheRate,
      perMillion, delta, sessions:sessions(rows).size};
  });
  const rank = item => order === 'tokens' ? item.tokens :
    order === 'unit' ? item.perMillion ?? -1 : item.stats.priced ? item.stats.cost : -1;
  return result.sort((a,b) => rank(b)-rank(a) || b.tokens-a.tokens || a.name.localeCompare(b.name));
}

function spendReview(data, spend) {
  const stats = spend(data.current);
  const prior = data.comparable ? spend(data.previous) : null;
  const difference = prior?.priced && stats.priced && !prior.excluded && !stats.excluded
    ? stats.cost - prior.cost : null;
  let peak = null;
  for (const [day,rows] of groups(data.current,r=>r.day)) {
    const part = spend(rows);
    if (part.priced && (!peak || part.cost > peak.cost)) peak = { day, cost:part.cost };
  }
  return { stats, difference, peak };
}

if (typeof module !== 'undefined') Object.assign(module.exports, {projectOf, breakdown, spendReview});
