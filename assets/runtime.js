// Loads data/*.csv and draws every [data-draw] element. No build step, no server code.
(() => {
  const sets = {}, calcs = {}, draws = {};
  const blank = (row) => { for (const k in row) if (row[k] === '') row[k] = null; return row; };
  const data = (id) => {
    if (calcs[id]) {
      const inputs = calcs[id].inputs.map(data);
      const bad = inputs.find((i) => i.status !== 'ok');
      return bad ? {status: bad.status, data: null} : {status: 'ok', data: calcs[id].fn(...inputs.map((i) => i.data))};
    }
    if (!sets[id]) {
      sets[id] = {status: 'loading', data: []};
      d3.csv(`data/${id}.csv`, {cache: 'no-cache'})
        .then((rows) => { sets[id] = {status: 'ok', data: rows.map(blank)}; }, () => { sets[id] = {status: 'error', data: []}; })
        .then(all);
    }
    return sets[id];
  };
  const run = (name) => document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => draws[name](el));
  const all = () => Object.keys(draws).forEach(run);
  window.dash = {
    data, colors: ['var(--series-1)', 'var(--series-2)'],
    calc: (id, def) => { calcs[id] = def; },
    draw: (name, fn) => { if (fn) draws[name] = fn; if (draws[name]) run(name); }
  };
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; all(); } });
})();
