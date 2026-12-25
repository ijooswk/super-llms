(() => {
const S = {type: '', region: '', sort: 'index', dir: -1, open: '', infra: '', col: 'eci', colDir: -1, all: false, harness: 'average', harnessDir: -1, harnessAll: false, compare: []};
const BAND = 3;
const TOP = 10;
const MAX_COMPARE = 5;
const mix = (r) => r.input_price === null || r.output_price === null ? null : (3 * r.input_price + +r.output_price) / 4;
const score = (v) => num(v) === null ? 'Unverified' : (+v).toFixed(1);
const byScore = (a, b) => (num(b.index) ?? -1) - (num(a.index) ?? -1);
const num = (v) => (v === null || v === undefined || v === '' ? null : +v);
const OK = ['Supported', 'Region available', 'Self-host'];
const color = (t) => t === 'Proprietary' ? dash.colors[0] : t === 'Open-weight' ? dash.colors[1] : 'var(--cds-chart-muted)';
const usd = (v) => v === null ? 'Unverified' : '$' + (v < 1 && Math.round(v * 1000) % 10 ? v.toFixed(3) : v.toFixed(2));
const inOut = (r) => num(r.input_price) === null || num(r.output_price) === null ? '' : `${usd(num(r.input_price))} in · ${usd(num(r.output_price))} out`;
const picked = (rows) => rows.filter((r) => (!S.type || r.type === S.type) && (!S.region || OK.includes(r[S.region])));
const message = (el, text) => { const p = document.createElement('p'); p.className = 'sl-sub'; p.textContent = text; el.replaceChildren(p); };
const waiting = (el, g) => {
  if (g.status === 'ok') return false;
  if (g.status === 'error') message(el, 'Could not load the data.'); else el.replaceChildren();
  return true;
};

dash.calc('leaders', {
  title: 'Leading models',
  description: 'Highest-index models overall, among open-weight models and under $5 per 1M tokens (blended), with the overall-to-open gap',
  inputs: ['models'],
  fn: (models) => {
    const best = (rows) => rows.filter((m) => num(m.index) !== null).sort(byScore)[0];
    const top = best(models);
    const open = best(models.filter((m) => m.type === 'Open-weight'));
    const value = best(models.filter((m) => mix(m) !== null && mix(m) < 5));
    if (!top || !open || !value) return [];
    const tied = models.filter((m) => score(m.index) === score(top.index)).sort(byScore).map((m) => m.model).join(' · ');
    return [{top_model: tied, top_index: +top.index, open_model: open.model, open_index: +open.index,
      gap: top.index - open.index, value_model: value.model, value_index: +value.index, value_cost: inOut(value)}];
  }
});

dash.calc('equivalents', {
  title: 'Comparable models and open-weight alternatives',
  description: 'Other models for each model, ordered by smallest index difference. diff is the peer index minus the model index',
  inputs: ['models'],
  fn: (models) => models.filter((m) => num(m.index) !== null).flatMap((m) => models.filter((p) => p.model !== m.model && num(p.index) !== null)
    .map((p) => ({model: m.model, peer: p.model, peer_type: p.type, peer_cost: mix(p) ?? '', peer_price: inOut(p), diff: p.index - m.index}))
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff) || b.diff - a.diff || a.peer_cost - b.peer_cost))
});

const node = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const signed = (d) => { const t = Math.abs(d).toFixed(1); return t === '0.0' ? t : (d > 0 ? '+' : '−') + t; };
const gb = (v) => (+v).toLocaleString('en-US') + 'GB';
const mark = (e, source, field, where) => { e.dataset.source = source; e.dataset.field = field; e.dataset.where = where; return e; };
const released = (r) => {
  const e = mark(node('span', 'sl-date', r.released ? d3.utcFormat('%b %-d, %Y')(new Date(r.released)) : 'Date unverified'), 'models', 'released', 'model=' + r.model);
  e.title = 'Release date';
  return e;
};
const openModel = (name, jump) => {
  S.open = S.open === name && !jump ? '' : name;
  if (jump) S.all = true;
  dash.draw('scores');
  document.querySelectorAll('.sl-model').forEach((b) => {
    if (b.dataset.model !== name) return;
    b.focus({preventScroll: true});
    if (jump) b.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  });
};
const jumpTo = (name) => {
  const g = dash.data('models');
  if (g.status === 'ok' && !picked(g.data).some((r) => r.model === name)) {
    S.type = ''; S.region = '';
    document.querySelectorAll('[data-sl-type]').forEach((b) => b.setAttribute('aria-pressed', String(!b.dataset.slType)));
    document.querySelectorAll('.sl-region').forEach((s) => { s.value = ''; });
    dash.draw('scatter'); dash.draw('rows');
  }
  openModel(name, true);
};
const detail = (r, cols) => {
  const box = node('div', 'sl-detail'); box.id = 'model-detail';
  const eq = dash.data('equivalents'), hw = dash.data('hardware');
  const peers = eq.status === 'ok' ? eq.data.filter((e) => e.model === r.model) : [];
  const spec = (name) => hw.status === 'ok' ? hw.data.find((h) => h.model === name) : null;
  const peerRow = (e) => {
    const d = node('div', 'sl-peer');
    const b = node('button', 'sl-open', e.peer); b.type = 'button'; b.onclick = () => jumpTo(e.peer);
    const v = node('span', 'sl-val'); v.append(mark(node('span', '', signed(e.diff)), 'equivalents', 'diff', 'model=' + e.model + '&peer=' + e.peer), ' pts');
    const h = spec(e.peer);
    const meta = [e.peer_type, e.peer_price || 'price unverified'];
    if (h) meta.push('min. ' + gb(h.min_memory_gb));
    d.append(b, v, node('span', 'sl-meta', meta.join(' · ')));
    return d;
  };
  const grid = node('div', 'sl-cols');

  const marks = node('section'), list = node('dl', 'sl-dl');
  marks.append(node('h3', 'sl-h3', 'Scores and error ranges'));
  cols.filter((c) => c.range).forEach((c) => {
    const v = c.get(r.model), e = v === null ? null : c.range(r.model);
    list.append(node('dt', '', c.name), node('dd', '', v === null ? 'No published result' : c.fmt(v) + (e ? ` (${e})` : '')));
  });
  marks.append(list);

  const same = node('section');
  same.append(node('h3', 'sl-h3', 'Comparable models (±' + BAND + ' pts)'));
  const near = peers.filter((e) => Math.abs(e.diff) <= BAND).slice(0, 5);
  same.append(...(near.length ? near.map(peerRow) : [node('p', 'sl-sub', num(r.index) === null ? 'No published score, so no comparison is available.' : 'No models within ' + BAND + ' points.')]));

  const open = node('section');
  open.append(node('h3', 'sl-h3', 'Closest open-weight models'));
  const free = peers.filter((e) => e.peer_type === 'Open-weight').slice(0, 3);
  if (free.length && Math.abs(free[0].diff) > BAND) open.append(node('p', 'sl-sub', 'There are no comparable open-weight models. These have the closest scores.'));
  open.append(...free.map(peerRow));
  if (!free.length) open.append(node('p', 'sl-sub', 'No published score, so no comparison is available.'));

  const hard = node('section');
  hard.append(node('h3', 'sl-h3', 'Minimum hardware'));
  const h = spec(r.model);
  if (h) {
    const m = node('div', 'sl-mem'); m.append(mark(node('span', '', gb(h.min_memory_gb)), 'hardware', 'min_memory_gb', 'model=' + r.model));
    const dl = node('dl', 'sl-dl');
    [['Minimum setup', h.min_setup], ['Smallest build', h.min_build], ['Official precision', h.full_setup], ['Weights', h.full_build], ['Parameters', h.params]]
      .forEach(([k, v]) => dl.append(node('dt', '', k), node('dd', '', v)));
    if (/^https:\/\//.test(h.source_url || '')) {
      const a = node('a', 'sl-link', new URL(h.source_url).hostname); a.href = h.source_url; a.target = '_blank'; a.rel = 'noopener';
      const dd = node('dd'); dd.append(a); dl.append(node('dt', '', 'Source'), dd);
    }
    hard.append(m, dl);
  } else if (hw.status === 'error') hard.append(node('p', 'sl-sub', 'Could not load the data.'));
  else hard.append(node('p', 'sl-sub', r.type === 'Proprietary' ? 'Available only through an API, so it cannot be self-hosted. If you need to self-host, see the minimum memory of the closest open-weight models.' : 'Weight availability is unverified, so hardware requirements cannot be shown.'));

  const infra = dash.data('infra'), places = dash.data('infra_regions');
  const plans = infra.status === 'ok' && places.status === 'ok' ? infra.data.filter((p) => p.model === r.model) : [];
  const setups = node('section', 'sl-setups');
  setups.append(node('h3', 'sl-h3', 'Recommended minimum setup by region'));
  if (plans.length) setups.append(node('p', 'sl-sub', 'Select a region for details. A starting point for business use, not sized for a number of users.'));
  else if (infra.status === 'error' || places.status === 'error') setups.append(node('p', 'sl-sub', 'Could not load the data.'));
  else setups.append(node('p', 'sl-sub', 'No recommendation yet.'));
  const link = (url) => { const a = node('a', 'sl-link', new URL(url).hostname); a.href = url; a.target = '_blank'; a.rel = 'noopener'; return a; };
  const areas = node('div', 'sl-places');
  places.data.forEach((g) => {
    const p = plans.find((x) => x.region === g.region);
    if (!p) return;
    const d = node('details', 'sl-place'), s = node('summary');
    s.append(node('b', '', g.name), mark(node('span', p.status === 'None confirmed' ? 'sl-unk' : '', p.setup), 'infra', 'setup', 'model=' + r.model + '&region=' + g.region));
    const dl = node('dl', 'sl-dl');
    [['Build', p.status], ['Where', p.where], ['Notes', p.note], ['Export rules', g.rules]].filter(([, v]) => v)
      .forEach(([k, v]) => dl.append(node('dt', '', k), node('dd', '', v)));
    const src = node('dd');
    [['setup', p.source_url], ['cloud regions', p.cloud_url], ['export rules', g.rules_url]].forEach(([k, u], i) => src.append(i ? ', ' : '', link(u), ` (${k})`));
    dl.append(node('dt', '', 'Sources'), src, node('dt', '', 'Checked'), node('dd', '', p.checked));
    d.open = (S.infra || S.region) === g.region;
    s.onclick = () => { S.infra = d.open ? '' : g.region; areas.querySelectorAll('details').forEach((o) => { if (o !== d) o.open = false; }); };
    d.append(s, dl); areas.append(d);
  });
  setups.append(areas);
  grid.append(marks, ...(h ? [hard, same, open] : [same, open, hard]));
  box.append(...(r.type === 'Open-weight' ? [setups, grid] : [grid]));
  return box;
};

dash.draw('lead', (el) => {
  const g = dash.data('leaders');
  const row = g.status === 'ok' && g.data ? g.data[0] : null;
  const f = el.dataset.field;
  el.textContent = !row ? '—' : typeof row[f] === 'number' ? row[f].toFixed(1) : row[f];
});
dash.draw('asof', (el) => {
  const g = dash.data('models');
  el.textContent = g.status === 'ok' && g.data.length ? d3.max(g.data, (r) => r.checked) : '—';
});

// Columns shared by the score table and the comparison.
const scoreColumns = () => {
  const sets = ['models', 'tasks', 'task_scores', 'vals_index', 'hardware'].map(dash.data);
  const bad = sets.find((g) => g.status === 'error') || sets.find((g) => g.status !== 'ok');
  if (bad) return {bad};
  const [models, tasks, taskScores, vals, hw] = sets.map((g) => g.data);
  const column = (key, name, rows, value, fmt, opts) => {
    const at = new Map(rows.map((r) => [r.model, r]));
    const get = (m) => at.has(m) ? value(at.get(m)) : null;
    const all = rows.map(value).filter((v) => v !== null), max = d3.max(all) ?? 1;
    const min = opts.from ?? (d3.min(all) ?? 0) - (max - (d3.min(all) ?? 0)) * .15;
    return {key, name, get, fmt, bar: opts.range && ((v) => max === min ? 100 : Math.max(2, 100 * (v - min) / (max - min))),
      range: opts.range && ((m) => opts.range(at.get(m))), source: opts.source, field: opts.field, where: opts.where || ''};
  };
  const percent = (v) => (Math.round(v * 10) / 10).toFixed(1) + '%';
  const spread = (r) => num(r.stderr) === null ? '' : '±' + (+r.stderr).toFixed(1);
  const price = (key, name, field) => column(key, name, models, (r) => num(r[field]), usd, {source: 'models', field});
  return {models, cols: [
    column('eci', 'Capability (ECI)', models, (r) => num(r.index), score, {source: 'models', field: 'index',
      range: (r) => num(r.low) === null || num(r.high) === null ? '' : score(r.low) + '–' + score(r.high)}),
    column('vals', 'Vals Index', vals, (r) => num(r.score), percent, {source: 'vals_index', field: 'score', range: spread}),
    ...tasks.map((t) => column('task:' + t.task, t.task, taskScores.filter((s) => s.task === t.task), (r) => num(r.score), percent,
      {source: 'task_scores', field: 'score', where: 'task=' + t.task + '&', range: spread, from: 0})),
    price('in', 'Input price', 'input_price'),
    price('out', 'Output price', 'output_price'),
    column('mem', 'Min. memory', hw, (r) => num(r.min_memory_gb), gb, {source: 'hardware', field: 'min_memory_gb'})]};
};
const missing = (c, r) => ['eci', 'in', 'out'].includes(c.key) ? 'Unverified' : c.key === 'mem' ? (r.type === 'Proprietary' ? 'API only' : 'Unverified') : '—';

dash.draw('scores', (el) => {
  const {bad, models, cols} = scoreColumns();
  if (bad) return waiting(el, bad);
  const by = cols.find((c) => c.key === S.col) || cols[0];
  const rows = picked(models).sort((a, b) => {
    const p = by.get(a.model), q = by.get(b.model);
    if (p === null || q === null) return (p === null) - (q === null) || byScore(a, b);
    return (p - q) * S.colDir || byScore(a, b);
  });
  if (!rows.length) return message(el, 'No models match the filters.');

  const table = node('table', 'sl-table sl-scores'), thead = node('thead'), tbody = node('tbody'), head = node('tr');
  head.append(node('th', '', 'Model'), ...cols.map((c) => {
    const th = node('th', 'sl-num'), b = node('button', 'sl-sort', c.name); b.type = 'button';
    th.setAttribute('aria-sort', c !== by ? 'none' : S.colDir < 0 ? 'descending' : 'ascending');
    b.onclick = () => {
      S.colDir = S.col === c.key ? -S.colDir : c.range ? -1 : 1;
      S.col = c.key;
      dash.draw('scores');
      el.querySelector('[aria-sort$="ending"] button').focus({preventScroll: true});
    };
    th.append(b);
    return th;
  }));
  // Start with the top rows, unless that would hide only one or two.
  const short = !S.all && rows.length > TOP + 2;
  (short ? rows.slice(0, TOP) : rows).forEach((r) => {
    const tr = node('tr'), first = node('td'), b = node('button', 'sl-open sl-model', r.model);
    const isOpen = S.open === r.model;
    tr.dataset.key = r.model;
    b.type = 'button'; b.dataset.model = r.model; b.onclick = () => openModel(r.model);
    b.setAttribute('aria-expanded', String(isOpen)); if (isOpen) b.setAttribute('aria-controls', 'model-detail');
    first.append(pick(r), b, released(r));
    tr.append(first, ...cols.map((c) => {
      const v = c.get(r.model);
      const td = mark(node('td', v === null ? 'sl-num sl-unk' : 'sl-num', v === null ? missing(c, r) : c.fmt(v)), c.source, c.field, c.where + 'model=' + r.model);
      if (v !== null && c.bar) {
        td.classList.add('sl-fill');
        td.style.setProperty('--w', c.bar(v) + '%'); td.style.setProperty('--c', color(r.type));
        const e = c.range(r.model); if (e) td.title = 'Error range: ' + e;
      }
      return td;
    }));
    tbody.append(tr);
    if (isOpen) {
      const line = node('tr'), td = node('td', 'sl-drop'), box = detail(r, cols);
      td.colSpan = cols.length + 1;
      box.style.width = (el.clientWidth - 2) + 'px';
      td.append(box); line.append(td); tbody.append(line);
    }
  });
  thead.append(head); table.append(thead, tbody);
  const wrap = node('div', 'sl-wrap'); wrap.append(table);
  const out = [wrap];
  if (rows.length > TOP + 2) {
    const b = node('button', 'sl-btn sl-all', short ? `Show all ${rows.length} models` : `Show top ${TOP}`); b.type = 'button';
    b.onclick = () => { S.all = !S.all; dash.draw('scores'); el.querySelector('.sl-all').focus({preventScroll: true}); };
    out.push(b);
  }
  const left = el.querySelector('.sl-wrap')?.scrollLeft || 0;
  el.replaceChildren(...out);
  wrap.scrollLeft = left;
  syncPicks();
});

// Comparison: tick models in the score table, then open them side by side.
const pick = (r) => {
  const label = node('label', 'sl-pick'), box = node('input');
  box.type = 'checkbox'; box.dataset.model = r.model; box.setAttribute('aria-label', 'Compare ' + r.model);
  box.style.setProperty('--c', color(r.type));
  box.onchange = () => setCompare(box.checked ? [...S.compare, r.model] : S.compare.filter((m) => m !== r.model));
  label.append(box);
  return label;
};
const syncPicks = () => document.querySelectorAll('.sl-pick input').forEach((box) => {
  box.checked = S.compare.includes(box.dataset.model);
  box.disabled = !box.checked && S.compare.length >= MAX_COMPARE;
  box.parentElement.title = box.disabled ? `You can compare up to ${MAX_COMPARE} models` : 'Compare ' + box.dataset.model;
});
const setCompare = (names) => {
  S.compare = names;
  syncPicks();
  dash.draw('compare-bar'); dash.draw('compare');
};
const compareDialog = document.getElementById('compare');
const button = (cls, text, click) => { const b = node('button', cls, text); b.type = 'button'; b.onclick = click; return b; };

dash.draw('compare-bar', (el) => {
  const n = S.compare.length;
  el.hidden = !n;
  if (!n) return el.replaceChildren();
  const go = button('sl-btn sl-go', n < 2 ? 'Select 1 more' : `Compare ${n} models`, () => { dash.draw('compare'); compareDialog.showModal(); });
  go.disabled = n < 2;
  const chips = node('div', 'sl-chips');
  chips.append(...S.compare.map((m) => {
    const b = button('sl-btn sl-chip', m + ' ×', () => { setCompare(S.compare.filter((o) => o !== m)); (el.querySelector('.sl-chip') || document.querySelector('.sl-pick input'))?.focus({preventScroll: true}); });
    b.setAttribute('aria-label', 'Remove ' + m + ' from the comparison');
    return b;
  }));
  const clear = button('sl-btn', 'Clear', () => { setCompare([]); document.querySelector('.sl-pick input')?.focus({preventScroll: true}); });
  el.replaceChildren(chips, go, clear);
});

dash.draw('compare', (el) => {
  const {bad, models, cols} = scoreColumns();
  if (bad) return waiting(el, bad);
  const rows = S.compare.map((m) => models.find((r) => r.model === m)).filter(Boolean);
  if (rows.length < 2) { if (compareDialog.open) compareDialog.close(); return el.replaceChildren(); }
  const table = node('table', 'sl-table sl-compare'), thead = node('thead'), head = node('tr');
  head.append(node('th', '', 'Model'), ...rows.map((r) => {
    const th = node('th'), sw = node('i', 'sl-sw'), x = button('sl-x', '×', () => {
      setCompare(S.compare.filter((m) => m !== r.model));
      if (compareDialog.open) el.querySelector('.sl-x').focus();
    });
    th.scope = 'col'; sw.style.background = color(r.type); x.setAttribute('aria-label', 'Remove ' + r.model);
    th.append(x, sw, r.model);
    return th;
  }));
  table.style.setProperty('--n', rows.length);
  thead.append(head);
  const group = (title, lines) => {
    const body = node('tbody'), tr = node('tr', 'sl-group'), th = node('th', '', title), rest = node('td');
    th.scope = 'rowgroup'; rest.colSpan = rows.length;
    tr.append(th, rest); body.append(tr, ...lines);
    return body;
  };
  const line = (name, cells) => { const tr = node('tr'), th = node('th', '', name); th.scope = 'row'; tr.append(th, ...cells); return tr; };
  // Bold the best published value, unless every published value looks the same.
  const values = (name, get, fmt, best, none, extra) => {
    const vs = rows.map(get), known = vs.filter((v) => v !== null);
    const top = known.length > 1 && new Set(known.map(fmt)).size > 1 ? fmt(best(known)) : null;
    return line(name, rows.map((r, i) => {
      const v = vs[i], td = node('td', v === null ? 'sl-unk' : ''), text = node(v !== null && fmt(v) === top ? 'b' : 'span', '', v === null ? none(r) : fmt(v));
      td.append(text);
      if (v !== null && extra) extra(td, r, v);
      return td;
    }));
  };
  const scored = (c) => values(c.name, (r) => c.get(r.model), c.fmt, d3.max, (r) => missing(c, r), (td, r, v) => {
    td.classList.add('sl-fill');
    td.style.setProperty('--w', c.bar(v) + '%'); td.style.setProperty('--c', color(r.type));
    const e = c.range(r.model); if (e) td.append(node('span', 'sl-range', e));
  });
  const priced = (name, get) => values(name, get, usd, d3.min, () => 'Unverified');
  const text = (name, get) => line(name, rows.map((r) => get(r)));
  const mem = cols.find((c) => c.key === 'mem');
  table.append(thead,
    group('Scores', cols.filter((c) => c.range).map(scored)),
    group('Price per 1M tokens', [priced('Input', (r) => num(r.input_price)), priced('Output', (r) => num(r.output_price)), priced('Blended (3:1)', mix)]),
    group('Specifications', [
      text('Context', (r) => cell(r.context || 'Unverified')),
      text('Min. memory', (r) => { const v = mem.get(r.model); return cell(v === null ? missing(mem, r) : mem.fmt(v), v === null ? 'sl-unk' : ''); }),
      text('Released', (r) => { const td = node('td'); td.append(released(r)); return td; }),
      text('Provider', (r) => cell(r.vendor)),
      text('Type', (r) => cell(r.type)),
      text('License', (r) => cell(r.license || 'Unverified')),
      text('Notes', (r) => cell(r.note || '—'))]),
    group('Availability', [['Hong Kong', 'hk'], ['China', 'cn'], ['South Korea', 'kr'], ['Japan', 'jp']].map(([name, k]) => text(name, (r) => region(r[k])))));
  el.replaceChildren(table);
});
compareDialog.querySelector('.sl-close').onclick = () => compareDialog.close();
compareDialog.onclick = (e) => { if (e.target === compareDialog) compareDialog.close(); };
dash.draw('task-notes', (el) => {
  const g = dash.data('tasks');
  if (waiting(el, g)) return;
  el.replaceChildren(...g.data.map((t) => {
    const li = node('li'), a = node('a', 'sl-link', t.benchmark); a.href = t.source_url; a.target = '_blank'; a.rel = 'noopener';
    li.append(node('b', '', t.task + '.'), ' ', a, ': ' + t.measures);
    return li;
  }));
});
dash.draw('task-asof', (el) => {
  const g = dash.data('task_scores');
  el.textContent = g.status === 'ok' && g.data.length ? d3.max(g.data, (r) => r.checked) : '—';
});
dash.draw('vals-meta', (el) => {
  const g = dash.data('vals_index');
  el.textContent = g.status === 'ok' && g.data.length ? d3.max(g.data, (r) => r[el.dataset.field]) : '—';
});
// Harness table: one column per model, so only the harness changes within a column.
const KNOWN = ['Claude Code', 'GitHub Copilot CLI', 'Codex', 'Kimi Code'];
dash.draw('harnesses', (el) => {
  const g = dash.data('harness_scores');
  if (waiting(el, g)) return;
  const models = [...d3.group(g.data, (r) => r.model)].map(([model, rs]) => ({model, effort: rs[0].effort}));
  const rows = [...d3.group(g.data, (r) => r.harness)].map(([name, rs]) => ({name, at: new Map(rs.map((r) => [r.model, r])),
    average: d3.mean(rs, (r) => +r.score), ties: rs.filter((r) => +r.rank === 1).length}));
  const value = (r, k) => k === 'average' || k === 'ties' ? r[k] : num(r.at.get(k)?.score);
  rows.sort((a, b) => (value(a, S.harness) - value(b, S.harness)) * S.harnessDir || b.average - a.average);
  const table = node('table', 'sl-table sl-harness'), thead = node('thead'), tbody = node('tbody'), head = node('tr');
  head.append(node('th', '', 'Harness'), ...[['average', 'Average'], ...models.map((m) => [m.model, m.model, m.effort + ' effort']), ['ties', 'Tied for first']].map(([k, name, sub]) => {
    const th = node('th', 'sl-num'), b = button('sl-sort', name, () => {
      S.harnessDir = S.harness === k ? -S.harnessDir : -1;
      S.harness = k;
      dash.draw('harnesses');
      el.querySelector('[aria-sort$="ending"] button').focus({preventScroll: true});
    });
    th.setAttribute('aria-sort', k !== S.harness ? 'none' : S.harnessDir < 0 ? 'descending' : 'ascending');
    th.append(b);
    if (sub) th.append(node('span', 'sl-range', sub));
    return th;
  }));
  // Short view: the top rows, plus widely used harnesses wherever they rank.
  rows.forEach((r, i) => {
    if (!S.harnessAll && i >= TOP && !KNOWN.includes(r.name)) return;
    const tr = node('tr'), first = node('td');
    first.append(node('span', 'sl-pos', String(i + 1)), r.name);
    tr.append(first, node('td', 'sl-num', r.average.toFixed(1) + '%'), ...models.map((m) => {
      const s = r.at.get(m.model);
      if (!s) return node('td', 'sl-num sl-unk', '—');
      const td = mark(node('td', 'sl-num sl-fill'), 'harness_scores', 'score', 'harness=' + r.name + '&model=' + m.model);
      td.style.setProperty('--w', s.score + '%'); td.style.setProperty('--c', 'var(--color-fg-muted)');
      td.title = `Error range: ${(+s.low).toFixed(1)}–${(+s.high).toFixed(1)}%`;
      td.append(node(+s.rank === 1 ? 'b' : 'span', '', (+s.score).toFixed(1) + '%'), node('span', 'sl-range', '$' + (+s.cost_per_solved).toFixed(2)));
      return td;
    }), node('td', 'sl-num', `${r.ties} of ${models.length}`));
    tbody.append(tr);
  });
  thead.append(head); table.append(thead, tbody);
  const wrap = node('div', 'sl-wrap'), left = el.querySelector('.sl-wrap')?.scrollLeft || 0;
  wrap.append(table);
  el.replaceChildren(wrap, button('sl-btn sl-all', S.harnessAll ? 'Show fewer' : `Show all ${rows.length} harnesses`, () => {
    S.harnessAll = !S.harnessAll; dash.draw('harnesses'); el.querySelector('.sl-all').focus({preventScroll: true});
  }));
  wrap.scrollLeft = left;
});
dash.draw('harness-meta', (el) => {
  const g = dash.data('harness_scores');
  el.textContent = g.status === 'ok' && g.data.length ? d3.max(g.data, (r) => r[el.dataset.field]) : '—';
});
dash.draw('scatter', (el) => {
  const g = dash.data('models');
  if (waiting(el, g)) return;
  const rows = picked(g.data).filter((r) => mix(r) && num(r.index) !== null).map((r) => ({...r, x: mix(r), y: +r.index}));
  if (!rows.length) return message(el, 'No models match the filters.');
  const W = el.clientWidth || 340, H = 360, m = {t: 14, r: 14, b: 44, l: 34};
  const x = d3.scaleLog().domain([0.1, 25]).range([m.l, W - m.r]);
  const y = d3.scaleLinear().domain([150, 177]).range([H - m.b, m.t]);
  const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img')
    .attr('aria-label', 'Scatter plot of blended price and ECI score. Values are in the score table above.');
  y.ticks(5).forEach((t) => {
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('text').attr('x', m.l - 8).attr('y', y(t)).attr('dy', '0.35em').attr('text-anchor', 'end').text(t);
  });
  [0.1, 0.3, 1, 3, 10].forEach((t) => svg.append('text').attr('x', x(t)).attr('y', H - m.b + 18).attr('text-anchor', 'middle').text('$' + t));
  svg.append('text').attr('x', (m.l + W - m.r) / 2).attr('y', H - 6).attr('text-anchor', 'middle').text('Blended price per 1M tokens');
  const tip = document.createElement('div'); tip.className = 'sl-tip'; tip.hidden = true;
  let shown = null, before = null;
  const show = (r) => {
    shown = r;
    tip.replaceChildren(...[r.model, `ECI ${r.y.toFixed(1)} · blended price ${usd(r.x)}`, inOut(r), r.type, 'Select for details'].map((t, i) => {
      const d = document.createElement('div'); d.textContent = t; if (!i) d.style.fontWeight = 600; return d;
    }));
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(0, Math.min(W - w, x(r.x) - w / 2)) + 'px';
    tip.style.top = (y(r.y) - h - 12 < 0 ? y(r.y) + 12 : y(r.y) - h - 12) + 'px';
  };
  const shape = d3.symbol().size(95).type((r) => r.type === 'Proprietary' ? d3.symbolCircle : r.type === 'Open-weight' ? d3.symbolSquare : d3.symbolTriangle);
  svg.append('g').selectAll('path').data(rows).join('path').attr('d', shape)
    .attr('transform', (r) => `translate(${x(r.x)},${y(r.y)})`).style('fill', (r) => color(r.type)).style('stroke', 'var(--color-panel)');
  el.replaceChildren(svg.node(), tip);
  let high = -Infinity;
  const front = rows.slice().sort((a, b) => a.x - b.x || b.y - a.y).filter((r) => r.y > high && ((high = r.y), true));
  const boxes = [];
  front.reverse().forEach((r) => {
    const left = x(r.x) > W * 0.5;
    const t = svg.append('text').attr('x', x(r.x) + (left ? -10 : 10)).attr('y', y(r.y)).attr('dy', '0.35em')
      .attr('text-anchor', left ? 'end' : 'start').style('fill', 'var(--color-fg)').text(r.model);
    const b = t.node().getBBox();
    const hit = b.x < m.l || b.x + b.width > W || boxes.some((o) => b.x < o.x + o.width && o.x < b.x + b.width && b.y < o.y + o.height && o.y < b.y + b.height)
      || rows.some((p) => p !== r && x(p.x) > b.x - 5 && x(p.x) < b.x + b.width + 5 && y(p.y) > b.y - 3 && y(p.y) < b.y + b.height + 3);
    if (hit) t.remove(); else boxes.push(b);
  });
  const near = (e) => {
    const [px, py] = d3.pointer(e, svg.node());
    const r = d3.least(rows, (p) => Math.hypot(x(p.x) - px, y(p.y) - py));
    if (Math.hypot(x(r.x) - px, y(r.y) - py) < 36) show(r); else { tip.hidden = true; shown = null; }
  };
  svg.on('pointermove', near).on('pointerdown', (e) => { before = shown; near(e); })
    .on('click', () => { if (shown && shown === before) jumpTo(shown.model); }).on('pointerleave', (e) => { if (e.pointerType === 'mouse') tip.hidden = true; });
});

const cell = (text, cls) => { const td = document.createElement('td'); td.textContent = text; if (cls) td.className = cls; return td; };
const region = (v) => cell(v, v === 'Not supported' ? 'sl-no' : v === 'Unverified' ? 'sl-unk' : v === 'Supported' ? 'sl-yes' : '');

dash.draw('rows', (el) => {
  const g = dash.data('models');
  const line = (text) => { const tr = document.createElement('tr'); const td = cell(text); td.colSpan = 15; tr.append(td); el.replaceChildren(tr); };
  if (g.status === 'error') return line('Could not load the data.');
  if (g.status !== 'ok') return el.replaceChildren();
  const hw = dash.data('hardware');
  const mem = new Map(hw.status === 'ok' ? hw.data.map((h) => [h.model, h.min_memory_gb]) : []);
  const rows = picked(g.data).map((r) => ({...r, mix: mix(r), min_memory_gb: mem.get(r.model)})).sort((a, b) => {
    const p = num(a[S.sort]), q = num(b[S.sort]);
    if (p === null || q === null) return (p === null) - (q === null);
    return (p - q) * S.dir || byScore(a, b);
  });
  if (!rows.length) return line('No models match the filters.');
  el.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr'); tr.dataset.key = r.model;
    const price = (k) => cell(usd(num(r[k])), num(r[k]) === null ? 'sl-num sl-unk' : 'sl-num');
    const first = document.createElement('td');
    const b = node('button', 'sl-open', r.model); b.type = 'button'; b.onclick = () => jumpTo(r.model); first.append(b, released(r));
    const need = num(r.min_memory_gb);
    tr.append(first, cell(r.vendor), cell(r.type), cell(score(r.index), num(r.index) === null ? 'sl-num sl-unk' : 'sl-num'), price('mix'), price('input_price'), price('output_price'),
      cell(r.context), cell(need !== null ? gb(need) : r.type === 'Proprietary' ? 'API only' : 'Unverified', need !== null ? 'sl-num' : 'sl-num sl-unk'), region(r.hk), region(r.cn), region(r.kr), region(r.jp), cell(r.license), cell(r.note || '', r.note ? 'sl-long' : ''));
    return tr;
  }));
});

dash.draw('region-rows', (el) => {
  const g = dash.data('regions');
  if (g.status !== 'ok') {
    if (g.status === 'error') { const tr = document.createElement('tr'); const td = cell('Could not load the data.'); td.colSpan = 7; tr.append(td); el.replaceChildren(tr); }
    else el.replaceChildren();
    return;
  }
  el.replaceChildren(...g.data.map((r) => {
    const tr = document.createElement('tr'); tr.dataset.key = r.provider;
    const src = document.createElement('td');
    if (/^https:\/\//.test(r.source_url || '')) {
      const a = document.createElement('a'); a.href = r.source_url; a.target = '_blank'; a.rel = 'noopener'; a.className = 'sl-link';
      a.textContent = new URL(r.source_url).hostname; src.append(a);
    }
    tr.append(cell(r.provider), region(r.hk), region(r.cn), region(r.kr), region(r.jp), cell(r.basis, 'sl-long'), src);
    return tr;
  }));
});

const benches = () => {
  const g = dash.data('benchmarks');
  return {...g, data: g.status === 'ok' ? g.data.slice().sort((a, b) => (num(b.difficulty) ?? -1) - (num(a.difficulty) ?? -1)) : []};
};
dash.draw('bench-count', (el) => { const g = benches(); el.textContent = g.data.length || '—'; });
dash.draw('bench-asof', (el) => { const g = benches(); el.textContent = g.data.length ? d3.max(g.data, (r) => r.checked) : '—'; });
dash.draw('bench-rows', (el) => {
  const g = benches();
  if (g.status === 'error') { const tr = document.createElement('tr'); const td = cell('Could not load the data.'); td.colSpan = 3; tr.append(td); return el.replaceChildren(tr); }
  el.replaceChildren(...g.data.map((r) => {
    const tr = document.createElement('tr'); tr.dataset.key = r.benchmark;
    const d = num(r.difficulty);
    tr.append(cell(r.benchmark), cell(r.run_by), cell(d === null ? 'Not published' : d.toFixed(1), d === null ? 'sl-num sl-unk' : 'sl-num'));
    return tr;
  }));
});
dash.draw('strip', (el) => {
  const g = benches(), models = dash.data('models');
  if (waiting(el, g)) return;
  const rows = g.data.filter((r) => num(r.difficulty) !== null).map((r) => ({...r, d: +r.difficulty}));
  const W = el.clientWidth || 340, R = 5, step = 2 * R + 1, m = {t: 26, r: 14, b: 44, l: 14};
  const x = d3.scaleLinear().domain([d3.min(rows, (r) => r.d) - 5, d3.max(rows, (r) => r.d) + 5]).range([m.l, W - m.r]);
  // Stack dots that would overlap, one lane per group.
  let top = m.t;
  const lanes = ['Epoch AI', 'Benchmark creator', 'Model developer'].map((name) => {
    const dots = rows.filter((r) => r.run_by === name).sort((a, b) => a.d - b.d), ends = [];
    dots.forEach((r) => { let k = ends.findIndex((e) => x(r.d) - e >= step); if (k < 0) k = ends.length; ends[k] = x(r.d); r.level = k; });
    const base = top + 24 + Math.max(1, ends.length) * step;
    dots.forEach((r) => { r.px = x(r.d); r.py = base - R - 1 - r.level * step; });
    const lane = {name, count: g.data.filter((r) => r.run_by === name).length, top, base};
    top = base + 16;
    return lane;
  });
  const H = top - 16 + m.b, floor = H - m.b;
  const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img')
    .attr('aria-label', 'Benchmarks by estimated difficulty, grouped by who ran them. Values are in the table below.');
  const scores = models.status === 'ok' ? models.data.map((r) => num(r.index)).filter((v) => v !== null) : [];
  if (scores.length) {
    const [a, b] = d3.extent(scores);
    svg.append('rect').attr('x', x(a)).attr('width', x(b) - x(a)).attr('y', m.t - 6).attr('height', floor - m.t + 6).style('fill', 'var(--color-fg)').style('opacity', .08);
    svg.append('text').attr('x', x(b)).attr('y', m.t - 12).attr('text-anchor', 'end').text(`Models on this page: ${a.toFixed(1)}–${b.toFixed(1)}`);
  }
  lanes.forEach((l) => {
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', l.base).attr('y2', l.base).style('stroke', 'var(--cds-chart-grid)');
    svg.append('text').attr('x', m.l).attr('y', l.top + 14).style('fill', 'var(--color-fg)').text(`${l.name} (${l.count})`);
  });
  x.ticks(W < 500 ? 4 : 8).forEach((t) => svg.append('text').attr('x', x(t)).attr('y', floor + 18).attr('text-anchor', 'middle').text(t));
  svg.append('text').attr('x', W / 2).attr('y', H - 6).attr('text-anchor', 'middle').text('Estimated difficulty (ECI points), harder to the right');
  const dots = svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (r) => r.px).attr('cy', (r) => r.py).attr('r', R)
    .style('fill', 'var(--color-fg-muted)');
  const tip = document.createElement('div'); tip.className = 'sl-tip'; tip.hidden = true;
  const hide = () => { tip.hidden = true; dots.style('fill', 'var(--color-fg-muted)'); };
  svg.on('pointermove pointerdown', (e) => {
    const [px, py] = d3.pointer(e, svg.node());
    const r = d3.least(rows, (p) => Math.hypot(p.px - px, p.py - py));
    if (!r || Math.hypot(r.px - px, r.py - py) > 24) return hide();
    dots.style('fill', (p) => p === r ? 'var(--color-fg)' : 'var(--color-fg-muted)');
    tip.replaceChildren(...[r.benchmark, 'Difficulty ' + r.d.toFixed(1), 'Run by: ' + r.run_by].map((t, i) => { const d = node('div', '', t); if (!i) d.style.fontWeight = 600; return d; }));
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(0, Math.min(W - w, r.px - w / 2)) + 'px';
    tip.style.top = (r.py - h - 12 < 0 ? r.py + 12 : r.py - h - 12) + 'px';
  }).on('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
  el.replaceChildren(svg.node(), tip);
});

const redraw = () => ['scores', 'scatter', 'rows'].forEach((n) => dash.draw(n));
document.querySelectorAll('[data-sl-c]').forEach((s) => { s.style.background = color(s.dataset.slC); });
const btns = document.querySelectorAll('[data-sl-type]');
btns.forEach((b) => b.addEventListener('click', () => {
  S.type = b.dataset.slType;
  btns.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
  redraw();
}));
document.querySelectorAll('.sl-region').forEach((s) => s.addEventListener('change', () => { S.region = s.value; S.infra = ''; redraw(); }));
const heads = document.querySelectorAll('[data-sl-sort]');
heads.forEach((h) => h.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  const k = h.dataset.slSort;
  S.dir = S.sort === k ? -S.dir : k === 'index' ? -1 : 1;
  S.sort = k;
  heads.forEach((o) => o.setAttribute('aria-sort', o === h ? (S.dir < 0 ? 'descending' : 'ascending') : 'none'));
  dash.draw('rows');
})));

// Charts need a visible container to measure, and links can point inside a closed section.
document.querySelectorAll('.sl-fold').forEach((d) => d.addEventListener('toggle', () => { if (d.open) dash.draw('strip'); }));
const reveal = () => {
  const target = document.getElementById(location.hash.slice(1));
  if (!target) return;
  for (let d = target.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
  target.scrollIntoView();
};
addEventListener('hashchange', reveal);
// The first jump waits for the data, because rows that load later would push the target down.
const settled = () => ['models', 'hardware', 'tasks', 'task_scores', 'vals_index', 'regions', 'benchmarks', 'infra', 'infra_regions', 'harness_scores'].every((id) => dash.data(id).status !== 'loading');
const first = () => settled() ? reveal() : setTimeout(first, 50);
if (location.hash) first();
})();
