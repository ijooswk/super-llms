"""Checks data/*.csv before publishing. Exits 1 on the first problem."""
import csv, pathlib, sys
D = pathlib.Path(__file__).resolve().parent.parent / 'data'
COLS = {
    'models': 'model,vendor,type,index,low,high,context,input_price,output_price,license,hk,cn,kr,jp,note,checked',
    'hardware': 'model,params,min_memory_gb,min_setup,min_build,full_setup,full_build,source_url',
    'benchmarks': 'benchmark,run_by,difficulty,checked',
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
    if any(m[k] not in STATUS for k in ('hk', 'cn', 'kr', 'jp')): fail(f'{n}: region status')
names = [b['benchmark'] for b in T['benchmarks']]
if len(names) != len(set(names)): fail('duplicate benchmark')
if len(names) < 40: fail('too few benchmarks')
for b in T['benchmarks']:
    if b['run_by'] not in {'Epoch AI', 'Benchmark creator', 'Model developer'}: fail(f"{b['benchmark']}: run_by")
    if b['difficulty']: float(b['difficulty'])
for name, rows in T.items():
    for x in rows:
        if any('가' <= c <= '힣' for v in x.values() for c in v): fail(f'{name}: text must be in English: {x}')
if len(seen) < 15: fail('too few models')
op = {m['model'] for m in T['models'] if m['type'] == 'Open-weight'}
hw = {h['model'] for h in T['hardware']}
if hw - op: fail(f'hardware rows without an open-weight model: {hw - op}')
for h in T['hardware']: float(h['min_memory_gb'])
print(f"OK: {len(seen)} models, {len(hw)} hardware rows, {len(names)} benchmarks; open-weight without hardware: {sorted(op - hw) or 'none'}")
