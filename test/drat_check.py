"""Independent RUP check of the DRAT proofs written by bounds.mjs."""
import json,pathlib
bad=0
for f in sorted((pathlib.Path(__file__).parent/'out').glob('*.proof.json')):
    cnf,drat=json.load(open(f))
    cls=[tuple(map(int,l.split()[:-1])) for l in cnf.split('\n') if l and l[0] not in 'cp']
    def rup(C):
        a={-l for l in C}
        while True:
            ch=False
            for c in cls:
                if any(l in a for l in c): continue
                u=[l for l in c if -l not in a]
                if not u: return True
                if len(set(u))==1: a.add(u[0]);ch=True
            if not ch: return False
    empty=False
    for l in drat.split('\n'):
        t=l.split()
        if not t or t[0]=='d': continue
        C=tuple(map(int,t[:-1]))
        if not rup(C): bad+=1;print(f.name,'lemma not RUP:',l);break
        cls.append(C)
        if not C: empty=True;break
    print(f.name,'empty clause derived:',empty);bad+=not empty
raise SystemExit(1 if bad else 0)
