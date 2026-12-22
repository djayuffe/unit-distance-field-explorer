"""Sigma.js renderer and graphology tools end to end in headless Chromium: renderer switch, hover, pin, drag,
edge tooltips, curved edges, arrows, borders, edge labels, context menus, zoom to sets, isolate/hide, fixed positions,
untangle, group outlines and circles, ForceAtlas2 (live and as a layout), Louvain communities, betweenness, shortest paths,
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
    # mapper parity: borders, arrows, edge labels, context menus, zoom to sets, isolate/hide, fixed positions, untangle, outlines, group circles
    sel=lambda id,v:ev(f"(()=>{{const s=$('#{id}');s.value='{v}';s.dispatchEvent(new Event('change'));}})()")
    sel('signode','border'); sel('sigedge','arrow'); pg.wait_for_timeout(300)
    ok(ev("SIG.K.R.getSetting('defaultNodeType')")=='border' and ev("SIG.K.R.getSetting('defaultEdgeType')")=='arrow','bordered vertices and arrows')
    sel('sigedge','curvedArrow'); pg.wait_for_timeout(200); ok(ev("SIG.K.R.getSetting('defaultEdgeType')")=='curvedArrow','curved arrows')
    sel('siglabels','length'); pg.wait_for_timeout(400)
    ok(ev("SIG.K.R.getSetting('renderEdgeLabels')&&!!SIG.K.R.getEdgeDisplayData('e0').label"),'edge labels show the layout length (%s)'%ev("SIG.K.R.getEdgeDisplayData('e0').label"))
    sel('siglabels','off'); sel('sigedge','line'); sel('signode','flat'); pg.wait_for_timeout(200)
    ok(ev("SIG.K.R.getSetting('minCameraRatio')<=.02&&SIG.K.R.getSetting('maxCameraRatio')>=10"),'camera zoom limits')
    xy=ev(f"(()=>{{const V={view};return [V.X[{i}],V.Y[{i}]];}})()"); r=pg.locator('#gc').bounding_box()
    pg.mouse.click(r['x']+xy[0],r['y']+xy[1],button='right'); pg.wait_for_timeout(300)
    txt=pg.inner_text('#ctx') if pg.is_visible('#ctx') else ''
    ok('Isolate 1-hop' in txt and 'Fix position' in txt and 'Zoom to vertex' in txt,'right-click on a vertex opens its menu')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100); ok(not pg.is_visible('#ctx'),'Esc closes the menu')
    pg.mouse.click(r['x']+xy[0],r['y']+xy[1],button='right'); pg.wait_for_timeout(200); pg.click('#ctx >> text="Select 1-hop neighbourhood"'); pg.wait_for_timeout(200)
    ok(ev("S.sel.size")==ev(f"S.adj[{i}].length+1") and not pg.is_visible('#ctx'),'menu: select the 1-hop neighbourhood')
    ev("fitSet(S.sel)"); pg.wait_for_timeout(700)
    ok(ev(f"(()=>{{const V={view},cv=$('#gc');return [...S.sel].every(v=>V.X[v]>=0&&V.Y[v]>=0&&V.X[v]<=cv.clientWidth&&V.Y[v]<=cv.clientHeight);}})()"),'zoom to selection keeps every selected vertex in view')
    ev("resetView()"); pg.wait_for_timeout(600); ev("clearSel()")
    ev("openCtx(-1,0,300,300)"); ok('Zoom to edge' in pg.inner_text('#ctx'),'edge menu'); ev("hideCtx()")
    ev("openCtx(-1,-1,300,300)"); t2=pg.inner_text('#ctx'); ok('Untangle' in t2 and 'ForceAtlas2' in t2 and 'group outlines' in t2,'background menu'); ev("hideCtx()")
    n0=ev("S.g.vertices.length"); k1=ev(f"S.adj[{i}].length+1"); ev(f"isolateHop({i},1)"); pg.wait_for_timeout(500)
    ok(ev("S.g.vertices.length")==k1 and ev("!!SIG.K&&SIG.K.n===S.g.vertices.length"),'isolate a 1-hop neighbourhood (%d of %d vertices) in sigma'%(ev("S.g.vertices.length"),n0))
    ev("$('#back').click()"); pg.wait_for_timeout(600); ok(ev("S.g.vertices.length")==n0,'Back restores the full graph')
    ev("hideSet(new Set([0]),'vertex 0')"); pg.wait_for_timeout(500); ok(ev("S.g.vertices.length")==n0-1,'hide a vertex'); ev("$('#back').click()"); pg.wait_for_timeout(600)
    j=ev("S.adj.map((a,k)=>[a.length,k]).sort((a,b)=>b[0]-a[0])[0][1]")
    ev(f"toggleFixed({j});fa2Toggle()"); pg.wait_for_timeout(600)
    a0=ev(f"[S.fa2Run.G.getNodeAttribute('{j}','x'),S.fa2Run.G.getNodeAttribute('{j}','y'),S.fa2Run.G.getNodeAttribute('{(j+1)%5}','x')]"); pg.wait_for_timeout(1500)
    a1=ev(f"[S.fa2Run.G.getNodeAttribute('{j}','x'),S.fa2Run.G.getNodeAttribute('{j}','y'),S.fa2Run.G.getNodeAttribute('{(j+1)%5}','x')]")
    ok(abs(a1[0]-a0[0])<1e-6 and abs(a1[1]-a0[1])<1e-6 and abs(a1[2]-a0[2])>1e-6,'a fixed vertex stays put while live ForceAtlas2 moves the rest')
    ev(f"toggleFixed({j})"); pg.wait_for_timeout(1200); ok(abs(ev(f"S.fa2Run.G.getNodeAttribute('{j}','x')")-a1[0])>1e-6,'released, it moves again'); ev("fa2Toggle()")
    ok(pg.locator('#gc').bounding_box() is not None and ev("S.fixed.size")==0,'fixed set empty after release')
    ev("S.pos.forEach((p,k)=>{if(k<10){p.x=0;p.y=0;}});S.glDirty=true;untangle()"); pg.wait_for_timeout(300)
    ok(ev("(()=>{for(let a=0;a<10;a++)for(let b=a+1;b<10;b++)if(Math.hypot(S.pos[a].x-S.pos[b].x,S.pos[a].y-S.pos[b].y)<1e-6)return false;return true;})()"),'untangle separates stacked vertices')
    sel('cmode','community'); wait("commReady()"); sel('hulls','on'); pg.wait_for_timeout(500)
    ok(ev("!!S.hullC&&S.hullC.groups.length>1") and ev("(()=>{const c=$('#gu'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let k=0;for(let q=3;q<d.length;q+=4)if(d[q])k++;return k;})()")>1000,'group outlines drawn under sigma (%d groups)'%ev("S.hullC?S.hullC.groups.length:0"))
    ev("selectProj('groups')"); pg.wait_for_timeout(600)
    ok(ev("S.proj==='groups'&&!!S.layouts.groups&&S.layouts.groups.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))"),'group-circle layout')
    ok(ev("(()=>{const L=S.layouts.groups,c=S.comm.labels,m=new Map();L.forEach((p,k)=>{let a=m.get(c[k]);if(!a)m.set(c[k],a=[0,0,0]);a[0]+=p.x;a[1]+=p.y;a[2]++;});const cs=[...m.values()].map(a=>[a[0]/a[2],a[1]/a[2]]);let mn=1e9;for(let a=0;a<cs.length;a++)for(let b=a+1;b<cs.length;b++)mn=Math.min(mn,Math.hypot(cs[a][0]-cs[b][0],cs[a][1]-cs[b][1]));return mn>.05;})()"),'each community gets its own disc')
    sel('hulls','off'); ev("S.fx=true"); pg.wait_for_timeout(400); ok(not errs,'FX particles run in sigma mode'); ev("S.fx=false")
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
