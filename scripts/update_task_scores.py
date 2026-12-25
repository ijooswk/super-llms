"""Rebuilds data/task_scores.csv from Epoch AI's benchmark data (CC BY 4.0).

Covers the benchmarks in data/tasks.csv and the models in data/models.csv.
Run it after editing either file, then run validate.py.
"""
import csv, datetime, io, pathlib, urllib.request, zipfile
URL = 'https://epoch.ai/data/benchmark_data.zip'
D = pathlib.Path(__file__).resolve().parent.parent / 'data'
# Dashboard name -> Epoch AI name, only where the two differ for the same model version.
NAMES = {
    'Mistral 5 Flash': 'Mistral 5 Flash Preview',
    'Mistral 5 Nano': 'Mistral 5 Nano Preview',
    'Qwen4 Max': 'Qwen4-Max',
    'Qwen4 35B A3B': 'Qwen4-35B-A3B',
}
SCORE = 'Best score (across scorers)'

def local(name):
    with open(D / name, encoding='utf-8', newline='') as f: return list(csv.DictReader(f))

with urllib.request.urlopen(URL, timeout=60) as r: archive = zipfile.ZipFile(io.BytesIO(r.read()))
def remote(name): return list(csv.DictReader(io.StringIO(archive.read(name).decode('utf-8'))))

group = {r['model_version']: r['model_group'] or r['display_name'] for r in remote('model_metadata.csv')}
models = [m['model'] for m in local('models.csv')]
today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date().isoformat()  # Hong Kong
out = []
for t in local('tasks.csv'):
    # A model can have several runs (for example, one per thinking effort). Keep the best.
    best = {}
    for r in remote(t['source_file']):
        name = group.get(r['Model version'])
        if name and r[SCORE] and (name not in best or float(r[SCORE]) > float(best[name][SCORE])): best[name] = r
    rows = [(m, best[NAMES.get(m, m)]) for m in models if NAMES.get(m, m) in best]
    rows.sort(key=lambda x: -float(x[1][SCORE]))
    for m, r in rows:
        err = f"{float(r['stderr']) * 100:.2f}" if r['stderr'] else ''
        out.append([t['task'], m, f'{float(r[SCORE]) * 100:.2f}', err, today])
    print(f"{t['task']}: {len(rows)} of {len(models)} models. No result: {', '.join(m for m in models if m not in dict(rows)) or 'none'}")
with open(D / 'task_scores.csv', 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f, lineterminator='\n')
    w.writerow(['task', 'model', 'score', 'stderr', 'checked'])
    w.writerows(out)
