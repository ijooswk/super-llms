(() => {
const S = {type: '', region: '', sort: 'index', dir: -1, open: '', task: ''};
const BAND = 3;
const mix = (r) => r.input_price === null || r.output_price === null ? null : (3 * r.input_price + +r.output_price) / 4;
const score = (v) => num(v) === null ? 'Unverified' : (+v).toFixed(1);
const byScore = (a, b) => (num(b.index) ?? -1) - (num(a.index) ?? -1);
const num = (v) => (v === null || v === undefined || v === '' ? null : +v);
const OK = ['Supported', 'Region available', 'Self-host'];
const color = (t) => t === 'Proprietary' ? dash.colors[0] : t === 'Open-weight' ? dash.colors[1] : 'var(--cds-chart-muted)';
const usd = (v) => v === null ? 'Unverified' : '$' + (v < 1 && Math.round(v * 1000) % 10 ? v.toFixed(3) : v.toFixed(2));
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
      gap: top.index - open.index, value_model: value.model, value_index: +value.index, value_cost: mix(value)}];
  }
});

dash.calc('equivalents', {
  title: 'Comparable models and open-weight alternatives',
  description: 'Other models for each model, ordered by smallest index difference. diff is the peer index minus the model index',
  inputs: ['models'],
  fn: (models) => models.filter((m) => num(m.index) !== null).flatMap((m) => models.filter((p) => p.model !== m.model && num(p.index) !== null)
    .map((p) => ({model: m.model, peer: p.model, peer_type: p.type, peer_cost: mix(p) ?? '', diff: p.index - m.index}))
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff) || b.diff - a.diff || a.peer_cost - b.peer_cost))
});

const node = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const signed = (d) => { const t = Math.abs(d).toFixed(1); return t === '0.0' ? t : (d > 0 ? '+' : '−') + t; };
const gb = (v) => (+v).toLocaleString('en-US') + 'GB';
const mark = (e, source, field, where) => { e.dataset.source = source; e.dataset.field = field; e.dataset.where = where; return e; };
const openModel = (name, jump) => {
  S.open = S.open === name && !jump ? '' : name;
  dash.draw('bars');
  document.querySelectorAll('.sl-row').forEach((b) => {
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
    dash.draw('scatter'); dash.draw('task-ranks'); dash.draw('vals-ranks'); dash.draw('rows');
  }
  openModel(name, true);
};
const detail = (r) => {
  const box = node('div', 'sl-detail'); box.id = 'model-detail';
  const eq = dash.data('equivalents'), hw = dash.data('hardware');
  const peers = eq.status === 'ok' ? eq.data.filter((e) => e.model === r.model) : [];
  const spec = (name) => hw.status === 'ok' ? hw.data.find((h) => h.model === name) : null;
  const peerRow = (e) => {
    const d = node('div', 'sl-peer');
    const b = node('button', 'sl-open', e.peer); b.type = 'button'; b.onclick = () => jumpTo(e.peer);
    const v = node('span', 'sl-val'); v.append(mark(node('span', '', signed(e.diff)), 'equivalents', 'diff', 'model=' + e.model + '&peer=' + e.peer), ' pts');
    const h = spec(e.peer);
    const meta = [e.peer_type, 'blended price ' + usd(num(e.peer_cost))];
    if (h) meta.push('min. ' + gb(h.min_memory_gb));
    d.append(b, v, node('span', 'sl-meta', meta.join(' · ')));
    return d;
  };
  const cols = node('div', 'sl-cols');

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
  cols.append(...(h ? [hard, same, open] : [same, open, hard]));
  box.append(cols);
  return box;
};

dash.draw('lead', (el) => {
  const g = dash.data('leaders');
  const row = g.status === 'ok' && g.data ? g.data[0] : null;
  const f = el.dataset.field;
  el.textContent = !row ? '—' : f === 'value_cost' ? usd(row[f]) : typeof row[f] === 'number' ? row[f].toFixed(1) : row[f];
});
dash.draw('asof', (el) => {
  const g = dash.data('models');
  el.textContent = g.status === 'ok' && g.data.length ? d3.max(g.data, (r) => r.checked) : '—';
});

dash.draw('bars', (el) => {
  const g = dash.data('models');
  if (waiting(el, g)) return;
  const rows = picked(g.data).sort(byScore);
  if (!rows.length) return message(el, 'No models match the filters.');
  const at = d3.scaleLinear().domain([d3.min(g.data, (r) => num(r.low) ?? Infinity) - 1, d3.max(g.data, (r) => num(r.high) ?? 0) + 1]).range([0, 100]);
  el.replaceChildren(...rows.flatMap((r) => {
    const row = document.createElement('button'); row.type = 'button'; row.className = 'sl-row'; row.dataset.model = r.model;
    const isOpen = S.open === r.model;
    row.setAttribute('aria-expanded', String(isOpen)); if (isOpen) row.setAttribute('aria-controls', 'model-detail');
    row.onclick = () => openModel(r.model);
    const name = document.createElement('span'); name.textContent = r.model;
    const track = node('span', 'sl-track');
    if (num(r.index) !== null) {
      const range = node('span', 'sl-range'), dot = node('span', 'sl-dot');
      range.style.left = at(+r.low) + '%'; range.style.width = (at(+r.high) - at(+r.low)) + '%'; range.style.background = color(r.type);
      dot.style.left = at(+r.index) + '%'; dot.style.background = color(r.type);
      track.append(range, dot);
      track.title = `90% interval ${score(r.low)}–${score(r.high)}`;
    }
    const val = document.createElement('span'); val.className = 'sl-val'; val.textContent = num(r.index) === null ? '—' : score(r.index);
    val.dataset.source = 'models'; val.dataset.field = 'index'; val.dataset.where = 'model=' + r.model;
    row.append(name, track, val);
    return isOpen ? [row, detail(r)] : [row];
  }));
});

const taskNow = (tasks) => tasks.find((t) => t.task === S.task) || tasks[0];
dash.draw('task-tabs', (el) => {
  const g = dash.data('tasks');
  if (waiting(el, g)) return;
  el.replaceChildren(...g.data.map((t) => {
    const b = node('button', 'sl-btn', t.task); b.type = 'button';
    b.setAttribute('aria-pressed', String(t === taskNow(g.data)));
    b.onclick = () => {
      S.task = t.task;
      [...el.children].forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      dash.draw('task-ranks');
    };
    return b;
  }));
});
dash.draw('task-asof', (el) => {
  const g = dash.data('task_scores');
  el.textContent = g.status === 'ok' && g.data.length ? d3.max(g.data, (r) => r.checked) : '—';
});
// Ranked score list for the models that match the filters, then the models without a result.
const ranking = (all, models, noneLabel, tag) => {
  const shown = picked(models);
  const type = new Map(shown.map((m) => [m.model, m.type]));
  const rows = all.filter((s) => type.has(s.model)).sort((a, b) => b.score - a.score);
  const list = node('ol', 'sl-ranks');
  list.append(...rows.map((r) => {
    const li = node('li', 'sl-rank');
    const b = node('button', 'sl-open', r.model); b.type = 'button'; b.onclick = () => jumpTo(r.model);
    const track = node('span', 'sl-track'), dot = node('span', 'sl-dot'), c = color(type.get(r.model));
    if (r.err !== null) {
      const range = node('span', 'sl-range'), lo = Math.max(0, r.score - r.err), hi = Math.min(100, r.score + r.err);
      range.style.left = lo + '%'; range.style.width = (hi - lo) + '%'; range.style.background = c;
      track.title = `Standard error ±${r.err.toFixed(1)}`;
      track.append(range);
    }
    dot.style.left = r.score + '%'; dot.style.background = c;
    track.append(dot);
    li.append(node('span', 'sl-val', String(1 + all.filter((o) => o.score > r.score).length)), b, track,
      tag(r, node('span', 'sl-val', (Math.round(r.score * 10) / 10).toFixed(1) + '%')));
    return li;
  }));
  const none = shown.filter((m) => !all.some((s) => s.model === m.model)).map((m) => m.model);
  const out = [rows.length ? list : node('p', 'sl-sub', 'No scored models match the filters.')];
  if (none.length) { const p = node('p', 'sl-sub', noneLabel + ': ' + none.join(', ')); p.style.marginBottom = '12px'; out.push(p); }
  return out;
};
dash.draw('task-ranks', (el) => {
  const sets = ['tasks', 'task_scores', 'models'].map(dash.data);
  const bad = sets.find((g) => g.status === 'error') || sets.find((g) => g.status !== 'ok');
  if (bad) return waiting(el, bad);
  const [tasks, scores, models] = sets.map((g) => g.data);
  const t = taskNow(tasks);
  const all = scores.filter((s) => s.task === t.task).map((s) => ({model: s.model, score: +s.score, err: num(s.stderr)}));
  const about = node('p', 'sl-sub');
  const a = node('a', 'sl-link', t.benchmark); a.href = t.source_url; a.target = '_blank'; a.rel = 'noopener';
  about.append(a, ': ' + t.measures);
  el.replaceChildren(about, ...ranking(all, models, 'No published result', (r, e) => mark(e, 'task_scores', 'score', 'task=' + t.task + '&model=' + r.model)));
});
dash.draw('vals-meta', (el) => {
  const g = dash.data('vals_index');
  el.textContent = g.status === 'ok' && g.data.length ? d3.max(g.data, (r) => r[el.dataset.field]) : '—';
});
dash.draw('vals-ranks', (el) => {
  const sets = ['vals_index', 'models'].map(dash.data);
  const bad = sets.find((g) => g.status === 'error') || sets.find((g) => g.status !== 'ok');
  if (bad) return waiting(el, bad);
  const [scores, models] = sets.map((g) => g.data);
  const all = scores.map((s) => ({model: s.model, score: +s.score, err: num(s.stderr)}));
  el.replaceChildren(...ranking(all, models, 'No ' + scores[0].version + ' result for this model version', (r, e) => mark(e, 'vals_index', 'score', 'model=' + r.model)));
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
    .attr('aria-label', 'Scatter plot of blended price and ECI score. Values are in the comparison table below.');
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
    tip.replaceChildren(...[r.model, `ECI ${r.y.toFixed(1)} · blended price ${usd(r.x)}`, r.type, 'Select for details'].map((t, i) => {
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
    const b = node('button', 'sl-open', r.model); b.type = 'button'; b.onclick = () => jumpTo(r.model); first.append(b);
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

const redraw = () => ['bars', 'task-ranks', 'vals-ranks', 'scatter', 'rows'].forEach((n) => dash.draw(n));
document.querySelectorAll('[data-sl-c]').forEach((s) => { s.style.background = color(s.dataset.slC); });
const btns = document.querySelectorAll('[data-sl-type]');
btns.forEach((b) => b.addEventListener('click', () => {
  S.type = b.dataset.slType;
  btns.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
  redraw();
}));
document.querySelectorAll('.sl-region').forEach((s) => s.addEventListener('change', () => { S.region = s.value; redraw(); }));
const heads = document.querySelectorAll('[data-sl-sort]');
heads.forEach((h) => h.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  const k = h.dataset.slSort;
  S.dir = S.sort === k ? -S.dir : k === 'index' ? -1 : 1;
  S.sort = k;
  heads.forEach((o) => o.setAttribute('aria-sort', o === h ? (S.dir < 0 ? 'descending' : 'ascending') : 'none'));
  dash.draw('rows');
})));
})();
