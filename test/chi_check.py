"""Cross-check every exact χ from datasets.mjs with an independent SAT solver (pip install python-sat)."""
import json,pathlib
from pysat.solvers import Solver
out=pathlib.Path(__file__).parent/'out'
G=json.load(open(out/'graphs.json'));C=json.load(open(out/'chi.json'))
def colourable(n,E,k):
    x=lambda v,c:v*k+c+1
    s=Solver(name='cd19',bootstrap_with=[[x(v,c) for c in range(k)] for v in range(n)]+[[-x(a,c),-x(b,c)] for a,b in E for c in range(k)])
    adj=[set() for _ in range(n)]
    for a,b in E: adj[a].add(b);adj[b].add(a)
    q=[]  # colours of a greedy clique are interchangeable: fix them (symmetry breaking)
    for v in sorted(range(n),key=lambda v:-len(adj[v])):
        if len(q)<k and all(u in adj[v] for u in q): q.append(v)
    for c,v in enumerate(q): s.add_clause([x(v,c)])
    return s.solve()
bad=checked=0
for g in G:
    lo,hi=C[g['name']]
    if lo!=hi: continue
    checked+=1
    if not colourable(g['n'],g['edges'],lo) or (lo>1 and colourable(g['n'],g['edges'],lo-1)): bad+=1;print('MISMATCH',g['name'],lo)
print('checked',checked,'mismatches',bad);raise SystemExit(1 if bad else 0)
