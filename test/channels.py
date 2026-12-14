"""Dimensions → channels, glyph signatures and field signatures, end to end in headless Chromium.
Usage: python3 test/channels.py   (pip install playwright; playwright install chromium)"""
import pathlib,sys
from playwright.sync_api import sync_playwright
INDEX=(pathlib.Path(__file__).resolve().parent.parent/'index.html').as_uri()
bad=0
def ok(c,msg):
    global bad
    print(('ok  ' if c else 'FAIL')+' '+msg)
    if not c: bad+=1
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':1440,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGE '+str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    wait=lambda js,t=180000:pg.wait_for_function(js,timeout=t)
    ev=pg.evaluate
    pg.goto(INDEX+'#Import'); wait("S.g")
    # an edge list: vertex fields come from the rows, network semantics follow
    opt=ev("[...document.querySelectorAll('#imsample option')].map(o=>o.textContent).find(t=>t.startsWith('Network inventory'))")
    pg.select_option('#imsample',label=opt); wait("S.meta.title==='inventory-links.csv'&&!jobs.ingest&&S.stats.alpha!==undefined")
    ok(ev("['medium','bandwidth_gbps','net.role'].every(f=>S.meta.attrFields.includes(f))"),'edge-list rows give the vertices fields: '+ev("S.meta.attrFields.join(', ')"))
    pg.click('#tabs >> text="Graph"')
    # dimensions: PCA over fields + structure
    ev("$('#dimm').value='pca';$('#dims').value='auto';$('#dimrun').click()"); wait("dimReady()")
    ok(ev("S.dimc.input").startswith('vertex attributes'),'auto features on an imported graph: '+ev("S.dimc.input"))
    ok(ev("$('#cmode').value")=='dim:biv' and ev("!!S.legend&&S.legend.biv"),'Compute switches the colour to embedding 1 × 2 with a bivariate legend')
    ok(ev("S.dimc.explain[1].length>0&&/site|region/.test(S.dimc.explain[1][0].name)"),'embedding 2 is explained by a field: '+ev("JSON.stringify(S.dimc.explain)")[:120])
    ok(ev("new Set(colours().cols).size")<=256,'bivariate colours are quantised (%d distinct)'%ev("new Set(colours().cols).size"))
    for m in ['dim:1','dim:2','dim:out']:
        ev(f"$('#cmode').value='{m}';S.colorCache=null"); ok(ev("colours().cols.length===S.g.vertices.length&&!!S.legend.ramp"),f'colour {m} has a ramp legend')
    ev("(()=>{const s=$('#sizeby');s.value='dim:out';s.dispatchEvent(new Event('change'));})()")
    ok(ev("!!vertexSizes()&&S.sizeRange[1]>S.sizeRange[0]"),'size by the outlier score')
    ok(ev("vertexFields().some(f=>f.name==='embedding outlier')"),'embedding fields are vertex fields (queries, CSV, layouts)')
    pg.fill('#gsearch','embedding outlier > 1'); pg.press('#gsearch','Enter'); pg.wait_for_timeout(300)
    ok(ev("S.sel.size")>0,'query on an embedding field selects %d vertices'%ev("S.sel.size"))
    # glyphs
    ev("S.glyph.mode='star';$('#glyphmode').value='star';S.glyph.auto=true;S.glyphAuto=null"); pg.wait_for_timeout(600)
    axes=ev("glyphData().axes.map(a=>a.name)")
    ok(3<=len(axes)<=8 and 'local_if' not in axes and not any(a.startswith('net.') for a in axes),'auto glyph fields: '+', '.join(axes))
    ok(pg.is_visible('#glyphkey'),'glyph key is shown')
    ok(ev("glyphData().axes.every(a=>{for(const t of a.v)if(t===t&&(t<0||t>1))return false;return true;})"),'every glyph value lies in [0, 1]')
    i=ev("S.adj.map((a,k)=>[a.length,k]).sort((a,b)=>b[0]-a[0])[0][1]")
    ok('— glyph —' in ev(f"glyphTip({i})"),'tooltip lists the glyph fields')
    ev(f"S.pin={i}"); pg.wait_for_timeout(500); ok(pg.locator('#inspector svg polygon').count()==2,'pinned vertex shows its signature against the median')
    ok(len(ev("(()=>{const cv=$('#gc');const{X,Y}=viewArrays(cv.clientWidth,cv.clientHeight);return glyphSvgPaths(X,Y,cv.clientWidth,cv.clientHeight);})()"))>0,'SVG export includes the glyphs')
    ev("S.glyph.mode='rose'"); pg.wait_for_timeout(300)
    pg.click('#tabs >> text="Analysis"'); pg.wait_for_timeout(700); ok(pg.locator('#selsig polygon').count()==2,'selection signature in Analysis')
    # field signatures
    pg.click('#tabs >> text="Data fields"'); ev("$('#fsrc').value='v'"); pg.click('#frun'); wait("FD.res&&!jobs.fields"); pg.wait_for_timeout(500)
    ok(pg.locator('#fsig .fsigcell').count()==ev("FD.res.fields.length"),'one field signature per field (%d)'%pg.locator('#fsig .fsigcell').count())
    pg.click('#fsigglyph'); pg.wait_for_timeout(500)
    f=ev("S.glyph.fields"); ok(not ev("S.glyph.auto") and 3<=len(f)<=8 and not ('role' in f and 'net.role' in f),'glyph from the most related fields, near-copies skipped: '+', '.join(f))
    # view link restores dimensions and glyphs
    link=ev("viewLink().url"); ok('dim=' in link and 'glyph=' in link and 'gf=' in link,'view link carries dimensions and glyphs')
    # exact graph: Map every channel, then reopen the link
    ev("$('#preset').value='de Grey Sa';$('#preset').dispatchEvent(new Event('change'))"); wait("S.g.vertices.length===397&&S.stats.coreNumbers")
    ev("S.glyph={mode:'off',fields:[],auto:true};$('#dimm').value='umap';mapEveryChannel()"); wait("dimReady()&&$('#cmode').value==='dim:biv'")
    ok(ev("S.dimc.input").startswith('16 Galois conjugate'),'exact graph: auto features are the Galois conjugates')
    ok(ev("S.sizeBy")=='dim:out' and ev("S.glyph.mode")=='star','Map every channel sets colour, size and glyphs')
    link=ev("viewLink().url"); p2=b.new_page(viewport={'width':1200,'height':800}); p2.on('pageerror',lambda e:errs.append('PAGE2 '+str(e)))
    p2.goto(link); p2.wait_for_function("S.g&&S.g.vertices.length===397&&dimReady()",timeout=180000); p2.wait_for_timeout(500)
    ok(p2.evaluate("[$('#cmode').value,S.sizeBy,S.glyph.mode,$('#dimm').value].join()")=='dim:biv,dim:out,star,umap','link reopens with the same channels')
    # a vertex-transitive graph: no field varies, so the glyph axes fall back on the embedding
    p2.close(); ev("$('#preset').value='Petersen';$('#preset').dispatchEvent(new Event('change'))"); wait("S.g.vertices.length===10&&S.stats.coreNumbers")
    ev("S.glyph={mode:'star',fields:[],auto:true};$('#glyphmode').value='star';S.glyphAuto=null"); wait("dimReady()&&glyphData().K===3",60000)
    ok(ev("glyphData().axes.map(a=>a.name).join()")=='embedding 1,embedding 2,embedding outlier','Petersen: glyph axes fall back on the embedding')
    pg.click('#tabs >> text="Graph"'); pg.wait_for_timeout(400); pg.click('#glyphkey .gk-head button >> nth=0'); pg.wait_for_timeout(300)
    ok(pg.locator('#glyphkey svg').count()==0 and pg.get_attribute('#glyphkey .gk-head button >> nth=0','aria-expanded')=='false','glyph key collapses')
    pg.click('#glyphkey .gk-head button >> nth=0'); pg.wait_for_timeout(300); ok(pg.locator('#glyphkey svg').count()==1,'and expands again')
    # outlier score against brute force
    w=ev("""(()=>{const n=2000,x=new Float32Array(n),y=new Float32Array(n);let a=7;const r=()=>{a=(a*16807)%2147483647;return a/2147483647;};for(let i=0;i<n;i++){x[i]=r()**2*3;y[i]=r();}
      const o=knnOutlier(x,y,10),b=new Float32Array(n);for(let i=0;i<n;i++){const d=[];for(let j=0;j<n;j++)if(j!==i)d.push((x[j]-x[i])**2+(y[j]-y[i])**2);d.sort((p,q)=>p-q);b[i]=Math.sqrt(d[9]);}
      const med=medianOf(b);let worst=0;for(let i=0;i<n;i++)worst=Math.max(worst,Math.abs(o[i]-b[i]/med));return worst;})()""")
    ok(w<1e-5,'grid k-nearest-neighbour outlier score matches brute force (max error %.1e)'%w)
    ok(not errs,'no page errors '+str(errs[:3]))
    b.close()
sys.exit(1 if bad else 0)
