"""Checks data/*.csv before publishing. Exits 1 on the first problem."""
import csv, datetime, pathlib, sys
D = pathlib.Path(__file__).resolve().parent.parent / 'data'
COLS = {
    'models': 'model,vendor,type,index,low,high,context,input_price,output_price,license,hk,cn,kr,jp,note,checked,released,release_url',
    'hardware': 'model,params,min_memory_gb,min_setup,min_build,full_setup,full_build,source_url',
    'benchmarks': 'benchmark,run_by,difficulty,checked',
    'tasks': 'task,benchmark,source_file,measures,source_url',
    'task_scores': 'task,model,score,stderr,checked',
    'vals_index': 'model,score,stderr,version,source_url,checked',
    'harness_scores': 'harness,model,effort,score,low,high,rank,cost_per_solved,release,checked',
    'infra': 'model,region,status,setup,where,note,source_url,cloud_url,checked',
    'infra_regions': 'region,name,rules,rules_url,checked',
    'regions': 'provider,hk,cn,kr,jp,basis,source_url',
}
def fail(m): sys.exit('FAIL: ' + m)
T = {}
for name, cols in COLS.items():
    with open(D / f'{name}.csv', encoding='utf-8', newline='') as f:
        r = csv.DictReader(f); T[name] = list(r)
    if ','.join(r.fieldnames) != cols: fail(f'{name}: columns changed')
    for x in T[name]:
        if None in x or None in x.values(): fail(f'{name}: wrong number of cells: {x}')
        u = x.get('source_url')
        if u is not None and not u.startswith('https://'): fail(f'{name}: source_url missing: {x}')
STATUS = {'Supported', 'Not supported', 'Region available', 'Self-host', 'Unverified'}
seen = set()
for m in T['models']:
    n = m['model']
    if n in seen: fail('duplicate model ' + n)
    seen.add(n)
    if m['type'] not in {'Proprietary', 'Open-weight', 'Weights unverified'}: fail(f'{n}: type')
    if m['index'] and not float(m['low']) <= float(m['index']) <= float(m['high']): fail(f'{n}: index outside its interval')
    for k in ('input_price', 'output_price'):
        if m[k] and float(m[k]) < 0: fail(f'{n}: {k}')
    if bool(m['released']) != m['release_url'].startswith('https://'): fail(f'{n}: a release date needs an https release_url, and the reverse')
    if m['released']:
        try: day = datetime.datetime.strptime(m['released'], '%Y-%m-%d').date()
        except ValueError: fail(f'{n}: released must be YYYY-MM-DD')
        if m['released'] != day.isoformat() or day > datetime.date.today() + datetime.timedelta(days=1): fail(f'{n}: released')
    if any(m[k] not in STATUS for k in ('hk', 'cn', 'kr', 'jp')): fail(f'{n}: region status')
names = [b['benchmark'] for b in T['benchmarks']]
if len(names) != len(set(names)): fail('duplicate benchmark')
if len(names) < 40: fail('too few benchmarks')
for b in T['benchmarks']:
    if b['run_by'] not in {'Epoch AI', 'Benchmark creator', 'Model developer'}: fail(f"{b['benchmark']}: run_by")
    if b['difficulty']: float(b['difficulty'])
tasks = [t['task'] for t in T['tasks']]
if len(tasks) != len(set(tasks)): fail('duplicate task')
pairs = [(s['task'], s['model']) for s in T['task_scores']]
if len(pairs) != len(set(pairs)): fail('duplicate task score')
for s in T['task_scores']:
    at = f"{s['task']}, {s['model']}"
    if s['task'] not in tasks: fail(f'{at}: unknown task')
    if s['model'] not in seen: fail(f'{at}: model is not in models.csv')
    if not 0 <= float(s['score']) <= 100: fail(f'{at}: score')
    if s['stderr'] and float(s['stderr']) < 0: fail(f'{at}: stderr')
for t in tasks:
    if sum(p[0] == t for p in pairs) < 5: fail(f'{t}: too few scores to rank')
vals = [v['model'] for v in T['vals_index']]
if len(vals) != len(set(vals)): fail('duplicate Vals Index model')
if len(vals) < 5: fail('too few Vals Index scores')
if len({v['version'] for v in T['vals_index']}) != 1: fail('Vals Index versions must not be mixed')
for v in T['vals_index']:
    n = v['model']
    if n not in seen: fail(f'Vals Index, {n}: model is not in models.csv')
    if not 0 <= float(v['score']) <= 100: fail(f'Vals Index, {n}: score')
    if v['stderr'] and float(v['stderr']) < 0: fail(f'Vals Index, {n}: stderr')
runs = T['harness_scores']
tools, bases = {r['harness'] for r in runs}, {r['model'] for r in runs}
if len({(r['harness'], r['model']) for r in runs}) != len(runs) or len(runs) != len(tools) * len(bases): fail('harness_scores: expected every harness once per model')
if len(tools) < 5: fail('too few harnesses')
if len({r['release'] for r in runs}) != 1: fail('harness_scores: releases must not be mixed')
if len({(r['model'], r['effort']) for r in runs}) != len(bases): fail('harness_scores: one effort per model')
for r in runs:
    at = f"harness_scores, {r['harness']}, {r['model']}"
    if not 0 <= float(r['low']) <= float(r['score']) <= float(r['high']) <= 100: fail(f'{at}: score outside its interval')
    if int(r['rank']) < 1 or float(r['cost_per_solved']) < 0: fail(f'{at}: rank or cost')
for m in bases:
    if not any(r['model'] == m and r['rank'] == '1' for r in runs): fail(f'harness_scores, {m}: nobody ranks first')
for name, rows in T.items():
    for x in rows:
        if any('가' <= c <= '힣' for v in x.values() for c in v): fail(f'{name}: text must be in English: {x}')
if len(seen) < 15: fail('too few models')
op = {m['model'] for m in T['models'] if m['type'] == 'Open-weight'}
hw = {h['model'] for h in T['hardware']}
if hw - op: fail(f'hardware rows without an open-weight model: {hw - op}')
for h in T['hardware']: float(h['min_memory_gb'])
areas = [a['region'] for a in T['infra_regions']]
if sorted(areas) != ['cn', 'hk', 'jp', 'kr']: fail('infra_regions: expected hk, cn, kr and jp once each')
for a in T['infra_regions']:
    if not a['rules'] or not a['rules_url'].startswith('https://'): fail(f"infra_regions, {a['region']}: rules or link missing")
plans = {(p['model'], p['region']) for p in T['infra']}
if len(plans) != len(T['infra']): fail('duplicate infra row')
for p in T['infra']:
    at = f"infra, {p['model']}, {p['region']}"
    if p['model'] not in op: fail(f'{at}: not an open-weight model in models.csv')
    if not p['cloud_url'].startswith('https://'): fail(f'{at}: cloud_url missing')
    if p['region'] not in areas: fail(f'{at}: unknown region')
    if p['status'] not in {'Official weights', 'Compressed build', 'None confirmed'}: fail(f'{at}: status')
    if not p['setup'] or (p['status'] == 'None confirmed') == bool(p['where']): fail(f'{at}: setup or where')
no_plan = sorted(m for m in op if any((m, a) not in plans for a in areas))
undated = [m['model'] for m in T['models'] if not m['released']]
print(f"OK: {len(seen)} models, {len(hw)} hardware rows, {len(names)} benchmarks, {len(tasks)} tasks, {len(pairs)} task scores, {len(vals)} Vals Index scores, {len(tools)} harnesses on {len(bases)} models; open-weight without hardware: {sorted(op - hw) or 'none'}; without a setup for every region: {no_plan or 'none'}; without a release date: {undated or 'none'}")
