"""Rebuilds data/harness_scores.csv from the Harness Leaderboard's public results (Apache-2.0).

Reads the newest frozen release, or a downloaded cells.csv given as the only argument.
Then run validate.py. Stops if the leaderboard adds, drops or renames a harness or model used here.
"""
import csv, datetime, io, json, pathlib, sys, urllib.request
BASE = 'https://huggingface.co/buckets/harness-hub/harness-leaderboard/resolve/'
D = pathlib.Path(__file__).resolve().parent.parent / 'data'
# (Leaderboard model, effort) -> name on this page. One setup per model: the highest effort tested.
MODELS = {
    ('zai-org/GLM-5.3-Flash', 'high'): 'GLM-5.3-Flash',
    ('deepseek-ai/DeepSeek-V4.1-Flash', 'high'): 'DeepSeek V4.1 Flash',
    ('mistralai/NemoChonk-Nano-95B-A7B-Preview', 'high'): 'Mistral 5 Nano',
    ('Qwen/Qwen4-35B-A3B-FP8', 'high'): 'Qwen4 35B A3B',
    ('thinkingmachines/Inkling-2-Mini', 'max'): 'Inkling 2 Mini',
    ('RecursiveSI/flint', 'default'): 'Flint',
}
NAMES = {
    'antigravity': 'Antigravity CLI', 'bionic': 'Bionic', 'claude-code': 'Claude Code', 'cline': 'Cline', 'codex': 'Codex',
    'copilot-cli': 'GitHub Copilot CLI', 'crush': 'Crush', 'deepseek-harness': 'DeepSeek Harness', 'fx': 'fx', 'goose': 'goose',
    'grok-build': 'Grok Build', 'hermes': 'Hermes Agent', 'kimi-code': 'Kimi Code', 'mini-swe-agent': 'mini-swe-agent',
    'minimax-code': 'MiniMax Code', 'mistral-vibe': 'Mistral Vibe', 'oh-my-pi': 'oh-my-pi', 'openclaw': 'OpenClaw',
    'opencode': 'OpenCode', 'openhands-sdk': 'OpenHands SDK', 'oppi': 'Oppi', 'pi': 'Pi', 'qwen-code': 'Qwen Code',
    'reasonix': 'Reasonix', 'zcode': 'ZCode',
}
BENCHMARKS = {'deep-swe', 'terminal-bench-2.1'}

def fetch(path):
    with urllib.request.urlopen(BASE + path, timeout=60) as r: return r.read().decode('utf-8')

if len(sys.argv) > 1: text = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
else: text = fetch(json.loads(fetch('releases/latest.json'))['path'] + 'cells.csv')
cells = {}
for r in csv.DictReader(io.StringIO(text)):
    if (r['model'], r['effort']) in MODELS: cells.setdefault((r['harness'], r['model'], r['effort']), []).append(r)
found = {k[0] for k in cells}
if found != set(NAMES): sys.exit(f'FAIL: harnesses changed. New: {sorted(found - set(NAMES))}. Gone: {sorted(set(NAMES) - found)}')
today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date().isoformat()  # Hong Kong
out = []
for (model, effort), name in MODELS.items():
    rows = []
    for h in NAMES:
        c = cells.get((h, model, effort), [])
        if {r['benchmark'] for r in c} != BENCHMARKS or len(c) != 2: sys.exit(f'FAIL: {h}, {model}: expected one row per benchmark')
        # Cost per solved task over both benchmarks, as the leaderboard counts it: mean cost of a scored attempt / share solved.
        cost = sum(float(r['cost_per_trial']) * int(r['n_scored']) for r in c) / sum(int(r['n_pass']) for r in c)
        s = c[0]
        rows.append([NAMES[h], name, effort, *(f'{float(s[k]) * 100:.2f}' for k in ('setup_score', 'setup_ci_low', 'setup_ci_high')),
                     s['setup_rank'], f'{cost:.2f}', s['release'], today])
    out += sorted(rows, key=lambda r: (-float(r[3]), r[0].lower()))
with open(D / 'harness_scores.csv', 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f, lineterminator='\n')
    w.writerow('harness,model,effort,score,low,high,rank,cost_per_solved,release,checked'.split(','))
    w.writerows(out)
print(f'{len(NAMES)} harnesses, {len(MODELS)} models, release {out[0][8]}')
