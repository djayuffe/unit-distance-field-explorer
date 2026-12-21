"""Build index.html: one self-contained page from src/ and the original app in original/.
Run: python3 build.py"""
import re,json,pathlib
ROOT=pathlib.Path(__file__).resolve().parent
X=ROOT/'original'; B=ROOT/'src'
read=lambda n:(X/n).read_text()
VERSION=(ROOT/'VERSION').read_text().strip()
assert re.fullmatch(r'\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?',VERSION),VERSION
def module(name,src,exports):
    src=re.sub(r'^import .*?;\s*$','',src,flags=re.M)
    src=re.sub(r'^export\s+','',src,flags=re.M)
    return f'const {name}=(()=>{{\n{src}\nreturn {{{exports}}};\n}})();\n'
dim=read('dimreduce.js').replace("const DIM = 32;","const DIM = vertices[0].fieldVec ? vertices[0].fieldVec.length : 32;").replace("v.fieldVec.length === 32","v.fieldVec.length === DIM")
vis=read('visualizer.js')+'\n'
def fn(name):
    i=vis.index('function '+name+'(')
    j=vis.index('\n}\n',i)+3
    return vis[i:j]
inv=''.join(fn(n) for n in ['computeDiameter','computeClusteringCoeff','computeOddGirth','computeGirth','estimateIndependence'])
inv=inv.replace('Math.min(n, 150)','n').replace('Math.min(n, 80)','n')
lib=''.join((B/f).read_text()+'\n' for f in ['core.js','engine.js','construct.js','sat.js','bounds.js','datasets.js','ingest.js','samples.js','embed.js','fieldml.js','graphops.js'])
lib+=module('Dim',dim,'spectralLayout,mdsLayout,forceLayout,pcaLayout,normalizeLayout,LiveForce,lovaszTheta')
lib+=module('PM',read('projection-math.js'),'extraProjection')
lib+=(B/'workers.js').read_text()
proj=module('PROJ',read('projections.js'),'PROJECTIONS')
gfx=module('FS',read('field-shader.js'),'fieldShader,boltVertex,boltFragment')
gfx+=module('PFX',read('postfx.js'),'Bloom')

parts=read('particles.js'); fsrc=read('field-shader.js')
psrc=parts if 'particleVertex' in parts else fsrc
gfx+=module('PT',psrc,'particleVertex,particleFragment')
gfx+='const GPU=(()=>{const{fieldShader,boltVertex,boltFragment}=FS,{Bloom}=PFX,{particleVertex,particleFragment}=PT;\n'+re.sub(r'^export\s+','',re.sub(r'^import .*?;\s*$','',read('gpu.js'),flags=re.M),flags=re.M)+'\nreturn GPU;})();\n'
# original preset
d=read('directions.js')
ts=[{'t':m.group(1),'flag':m.group(2)=='true'} for m in re.finditer(r"\{ name: '([^']+)',\s*moser: (true|false)",d)]
sources={p.name:p.read_text() for p in sorted(X.glob('*.js'))}
safe=lambda o:json.dumps(o,ensure_ascii=False).replace('</','<\\/')
html=(B/'page.html').read_text()
for k,v in {'/*VGRAPH*/':(B/'vendor-graphkit.js').read_text(),'/*VSIGMA*/':(B/'vendor-sigmakit.js').read_text(),'/*LIB*/':lib,'/*GFX*/':proj+gfx,'/*APP*/':''.join((B/f).read_text()+'\n' for f in ['charts.js','glgraph.js','app.js','layouts.js','datafields.js','graphux.js','channels.js','sigmaview.js','codemap.js']),'/*TS*/':safe(ts),'/*SRC*/':safe(sources)}.items():
    assert k in html,k
    if k in ('/*LIB*/','/*GFX*/','/*APP*/','/*VGRAPH*/','/*VSIGMA*/'): assert '</script' not in v,k
    html=html.replace(k,v,1)
assert html.count('%%VERSION%%')>=2
html=html.replace('%%VERSION%%',VERSION)
(ROOT/'index.html').write_text(html)
print(f'index.html {len(html):,} bytes · version {VERSION} · {len(ts)} t-values')
