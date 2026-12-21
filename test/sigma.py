"""Sigma.js renderer and graphology tools end to end in headless Chromium: renderer switch, hover, pin, drag,
edge tooltips, curved edges, ForceAtlas2 (live and as a layout), Louvain communities, betweenness, shortest paths,
large graphs. Usage: python3 test/sigma.py   (pip install playwright; playwright install chromium)"""
import pathlib,sys,time
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent;INDEX=(ROOT/'index.html').as_uri();BIG=ROOT/'test'/'out'/'big_nodelink.json'
bad=0
def ok(c,msg):
    global bad
    print(('ok  ' if c else 'FAIL')+' '+msg)
    if not c: bad+=1
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':1280,'height':800}); errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGE '+str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    ev=pg.evaluate; wait=lambda js,t=180000:pg.wait_for_function(js,timeout=t)
    pg.goto(INDEX+'#Graph'); wait("S.g&&S.stats.alpha!==undefined")
    ok(ev("typeof SigmaKit==='object'&&typeof GraphKit==='object'"),'sigma and graphology bundles load')
    ev("$('#renderer').value='sigma';$('#renderer').dispatchEvent(new Event('change'))"); wait("!!SIG.K")
    ok(ev("SIG.K.G.order===S.g.vertices.length&&SIG.K.G.size===S.g.edges.length"),'sigma graph mirrors the graph (%d vertices, %d edges)'%(ev("SIG.K.G.order"),ev("SIG.K.G.size")))
    ok(ev("getComputedStyle($('#gc')).pointerEvents")=='none' and ev("getComputedStyle($('#gg')).display")=='none','overlay passes the mouse to sigma; built-in WebGL layer hidden')
    view="(()=>{const cv=$('#gc');const c=colours();return sigmaView(cv.clientWidth,cv.clientHeight,0,{cols:c.cols,ckey:c.key,ecols:edgeColours(),alpha:eAlpha(S.g.edges.length),r:vRadius(S.pos.length),sz:vertexSizes(),szk:sizeKey()});})()"
    i=ev("S.adj.map((a,k)=>[a.length,k]).sort((a,b)=>b[0]-a[0])[0][1]")
    xy=ev(f"(()=>{{const V={view};return [V.X[{i}],V.Y[{i}]];}})()"); r=pg.locator('#gc').bounding_box()
    pg.mouse.move(r['x']+xy[0],r['y']+xy[1]); pg.wait_for_timeout(500)
    ok(ev("S.hover")==i and pg.is_visible('#tip'),'hovering a vertex in sigma sets the hover and shows the tooltip')
    ok(ev("!!SIG.K.hovN&&SIG.K.hovN.size")==ev(f"S.adj[{i}].length+1"),'hover highlights the neighbourhood')
    pg.mouse.click(r['x']+xy[0],r['y']+xy[1]); pg.wait_for_timeout(300); ok(ev("S.pin")==i,'clicking pins the vertex')
    # drag
    pg.mouse.move(r['x']+xy[0],r['y']+xy[1]); pg.mouse.down(); pg.mouse.move(r['x']+xy[0]+60,r['y']+xy[1]+40,steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    nx=ev(f"(()=>{{const V={view};return [V.X[{i}],V.Y[{i}]];}})()")
    ok(abs(nx[0]-xy[0]-60)<6 and abs(nx[1]-xy[1]-40)<6,'dragging moves the vertex (%.0f, %.0f px)'%(nx[0]-xy[0],nx[1]-xy[1]))
    pg.mouse.move(5,5); pg.wait_for_timeout(200)
    # edge tooltip
    ev("SIG.K.hoverEdge=0"); pg.wait_for_timeout(300); ok('edge 0' in pg.inner_text('#tip'),'edge tooltip names the endpoints'); ev("SIG.K.hoverEdge=-1")
    ev("$('#sigedge').value='curve';$('#sigedge').dispatchEvent(new Event('change'))"); pg.wait_for_timeout(300)
    ok(ev("SIG.K.R.getSetting('defaultEdgeType')")=='curve','curved edges')
    # communities, betweenness, path
    ev("$('#cmode').value='community';S.colorCache=null"); wait("commReady()")
    ok(ev("S.comm.count>1&&S.comm.modularity>0.3"),'Louvain: %d communities, Q = %.3f'%(ev("S.comm.count"),ev("S.comm.modularity")))
    ok(ev("vertexFields().some(f=>f.name==='community')"),'community is a vertex field')
    pg.fill('#gsearch','community = C1'); pg.press('#gsearch','Enter'); pg.wait_for_timeout(300)
    ok(ev("S.sel.size")==ev("S.comm.sizes[0]"),'query community = C1 selects the largest community'); ev("clearSel()")
    ev("(()=>{const s=$('#sizeby');s.value='betweenness';s.dispatchEvent(new Event('change'));})()"); wait("S.btw&&S.btw.gen===S.gen")
    ok(ev("Math.max(...S.btw.v)>0&&S.btw.v.every(x=>x>=0&&x<=1)"),'betweenness centrality in [0, 1]')
    t=ev("S.g.vertices.length-1"); ev(f"S.pin=0;pathStart();pathTarget({t})")
    ok(ev("S.path.nodes.length")-1==ev(f"(()=>{{const d=new Int32Array(S.adj.length).fill(-1);d[0]=0;const q=[0];for(let h=0;h<q.length;h++)for(const v of S.adj[q[h]])if(d[v]<0){{d[v]=d[q[h]]+1;q.push(v);}}return d[{t}];}})()"),'shortest path has BFS length %d'%(ev("S.path.nodes.length")-1))
    ev(view); ok(ev("SIG.K.pathE.size")==ev("S.path.nodes.length")-1,'path edges highlighted in sigma')
    ev("document.activeElement&&document.activeElement.blur()"); pg.keyboard.press('Escape'); ok(ev("S.path")is None,'Esc clears the path')
    # live ForceAtlas2, then keep it
    p0=ev("S.pos[1].x"); ev("fa2Toggle()"); pg.wait_for_timeout(2000); ev("fa2Toggle()")
    ok(ev("!!S.layouts.fa2&&S.proj==='fa2'") and abs(ev("S.pos[1].x")-p0)>1e-3,'live ForceAtlas2 moves the vertices and is kept as a layout')
    # worker ForceAtlas2 layout in the 2D renderer
    ev("$('#renderer').value='canvas';$('#renderer').dispatchEvent(new Event('change'));delete S.layouts.fa2;S.proj='geometric';selectProj('fa2')"); wait("!!S.layouts.fa2",120000)
    ok(ev("!SIG.K&&!!S.linfo.fa2&&S.linfo.fa2.info.settings&&S.linfo.fa2.info.settings.noverlap"),'ForceAtlas2 + noverlap layout from the worker; sigma released when switching renderer')
    # large graph
    if BIG.exists():
        ev("$('#renderer').value='sigma';$('#renderer').dispatchEvent(new Event('change'))")
        g=ev("S.gen"); pg.set_input_files('#openfile',str(BIG)); wait(f"S.gen>{g}&&S.stats.alpha!==undefined",300000); pg.click('#tabs >> text="Graph"'); pg.wait_for_timeout(1500)
        t0=time.time(); ms=ev("(()=>{const t=performance.now();for(let k=0;k<5;k++)drawGraph(performance.now());return (performance.now()-t)/5;})()")
        ok(ev("!!SIG.K&&SIG.K.n===S.g.vertices.length") and ms<250,'sigma on %d vertices, %d edges: %.0f ms per frame'%(ev("S.g.vertices.length"),ev("S.g.edges.length"),ms))
    ok(not errs,'no page errors '+str(errs[:3]))
    b.close()
sys.exit(1 if bad else 0)
