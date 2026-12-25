"""Checks data/*.csv before publishing. Exits 1 on the first problem."""
import csv, pathlib, sys
D = pathlib.Path(__file__).resolve().parent.parent / 'data'
COLS = {
    'models': 'model,vendor,type,index,low,high,context,input_price,output_price,license,hk,cn,kr,jp,note,checked',
    'hardware': 'model,params,min_memory_gb,min_setup,min_build,full_setup,full_build,source_url',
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
STATUS = {'지원', '미지원', '리전 있음', '자체 구동', '미확인'}
seen = set()
for m in T['models']:
    n = m['model']
    if n in seen: fail('duplicate model ' + n)
    seen.add(n)
    if m['type'] not in {'상용', '오픈 웨이트', '공개 여부 미확인'}: fail(f'{n}: type')
    if m['index'] and not float(m['low']) <= float(m['index']) <= float(m['high']): fail(f'{n}: index outside its interval')
    for k in ('input_price', 'output_price'):
        if m[k] and float(m[k]) < 0: fail(f'{n}: {k}')
    if any(m[k] not in STATUS for k in ('hk', 'cn', 'kr', 'jp')): fail(f'{n}: region status')
if len(seen) < 15: fail('too few models')
op = {m['model'] for m in T['models'] if m['type'] == '오픈 웨이트'}
hw = {h['model'] for h in T['hardware']}
if hw - op: fail(f'hardware rows without an open-weight model: {hw - op}')
for h in T['hardware']: float(h['min_memory_gb'])
print(f"OK: {len(seen)} models, {len(hw)} hardware rows; open-weight without hardware: {sorted(op - hw) or 'none'}")
