"""Large inputs for scaling tests, written to out/: float lattice CSV (49,537 points), 60k-vertex edge list,
30k-vertex JSON node-link, and a 1M-edge CSV that triggers the size reduction."""
import random,math,json,pathlib
out=pathlib.Path(__file__).parent/'out';out.mkdir(exist_ok=True)
R=128;pts=[(a+b/2,b*math.sqrt(3)/2) for a in range(-R,R+1) for b in range(max(-R,-a-R),min(R,-a+R)+1)]
(out/'big_lattice.csv').write_text('x,y\n'+''.join(f'{x:.12f},{y:.12f}\n' for x,y in pts))
def ba(n,m,seed):
    random.seed(seed);E=[];rep=[]
    for v in range(m+1):
        for u in range(v):E.append((u,v));rep+=[u,v]
    for v in range(m+1,n):
        t=set()
        while len(t)<m:t.add(random.choice(rep))
        for u in t:E.append((u,v));rep+=[u,v]
    return E
(out/'big_ba.txt').write_text('# BA 60000 5\n'+''.join(f'{a} {b}\n' for a,b in ba(60000,5,1)))
(out/'huge_ba.csv').write_text('src,dst,w\n'+''.join(f'n{a},n{b},{(a*7+b)%10}\n' for a,b in ba(200000,5,2)))
random.seed(4);E=ba(30000,3,4)
json.dump({'nodes':[{'id':i,'name':f'host{i}','site':f's{i%20}','pos':[random.random(),random.random()]} for i in range(30000)],'links':[{'source':a,'target':b,'weight':random.random()} for a,b in E]},open(out/'big_nodelink.json','w'))
print('written to',out)
