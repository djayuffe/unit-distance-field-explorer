"""End-to-end browser test (pip install playwright; playwright install chromium).
Usage: python3 test/browser.py [large files from generate_big.py ...]"""
import time,sys,pathlib
INDEX=(pathlib.Path(__file__).resolve().parent.parent/'index.html').as_uri()
SHOTS=pathlib.Path(__file__).resolve().parent/'out'
SHOTS.mkdir(exist_ok=True)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1440,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto(INDEX)
    wait=lambda js,t=120000:pg.wait_for_function(js,timeout=t)
    txt=lambda s:pg.inner_text(s).replace('\n',' ')
    wait("S.g && S.stats.alpha!==undefined"); print('init',txt('#tiles'))
    pg.click('#tabs >> text=Import'); pg.screenshot(path=str(SHOTS)+'/imp0.png')
    names=pg.evaluate("Samples.list.map(s=>s.name)")
    for n in names:
        g=pg.evaluate("S.gen"); pg.select_option('#imsample',label=n)
        wait(f"S.gen>{g} || /✗/.test(document.querySelector('#imlog').textContent)")
        print(n[:44].ljust(44),'|',txt('#tiles'),'|',txt('#imlog')[:230])
    pg.screenshot(path=str(SHOTS)+'/imp1.png',full_page=False)
    # role edit + filter on links.csv
    g=pg.evaluate("S.gen"); pg.select_option('#imsample',label=names[0]); wait(f"S.gen>{g}")
    pg.fill('#imfilter','bandwidth_gbps >= 100'); g=pg.evaluate("S.gen"); pg.click('#imbuild'); wait(f"S.gen>{g}"); print('filtered',txt('#tiles'),txt('#imlog')[:200])
    pg.fill('#imfilter','bandwidth_gbps >== 1'); print('bad filter:',txt('#imcheck'),pg.is_disabled('#imbuild'))
    pg.fill('#imfilter','')
    # header override
    pg.select_option('#imhead','no'); wait("/header no/.test(document.querySelector('#imsum').textContent)"); print('header override:',txt('#imsum'))
    # roles: field table select for 'medium' -> group
    sel=pg.locator('#imfields select').nth(0); print('roles field0:',sel.input_value())
    pg.screenshot(path=str(SHOTS)+'/imp2.png')
    # drop a file
    pg.evaluate("""()=>{const dt=new DataTransfer();dt.items.add(new File(['a,b\\nb,c\\nc,a\\nc,d'],'tri.csv',{type:'text/csv'}));
      for(const t of ['dragenter','dragover','drop'])window.dispatchEvent(new DragEvent(t,{dataTransfer:dt,bubbles:true,cancelable:true}));}""")
    wait("S.g.vertices.length===4"); print('drop',txt('#tiles'),pg.evaluate("S.tab"))
    pg.click('#tabs >> text=Graph'); pg.click('#back'); print('back',txt('#tiles'),txt('#graphtitle'))
    # big files
    for f in sys.argv[1:]:
        g=pg.evaluate("S.gen"); t=time.time()
        pg.set_input_files('#openfile',f); wait(f"S.gen>{g}",300000); tb=time.time()-t
        pg.click('#tabs >> text=Graph'); pg.wait_for_timeout(2500)
        fps=pg.evaluate("""()=>new Promise(r=>{let n=0;const t0=performance.now();const f=()=>{n++;if(performance.now()-t0<3000)requestAnimationFrame(f);else r(n/3);};requestAnimationFrame(f);})""")
        ms=pg.evaluate("()=>{const t=performance.now();drawGraph(performance.now());return performance.now()-t;}")
        pg.mouse.move(700,450); pg.wait_for_timeout(300)
        hov=pg.evaluate("()=>{const t=performance.now();drawGraph(performance.now());return performance.now()-t;}")
        t=time.time(); wait("S.stats.alpha!==undefined",120000); ts=time.time()-t
        pg.screenshot(path=str(SHOTS)+'/big_'+f.split('/')[-1]+'.png')
        print(f.split('/')[-1],'load',round(tb,1),'s',txt('#tiles'),'| fps',round(fps,1),'draw ms',round(ms,1),'hover ms',round(hov,1),'| stats extra',round(ts,1),'s')
        pg.select_option('#proj','mds'); print('   mds:',txt('#pdesc')); pg.select_option('#proj','geometric')
        pg.click('#tabs >> text=Analysis'); pg.click('[data-bound=spectrum]'); wait("/Lanczos|computed/.test(document.querySelector('#boundmsg').textContent)",120000); print('   ',txt('#boundmsg')); print('   ',txt('#inv')[:400])
        pg.click('#solve'); wait("/proven|Time limit/.test(document.querySelector('#solvemsg').textContent)",200000); print('   ',txt('#solvemsg'))
        pg.fill('#vq','1'); print('   vq',txt('#vnote'))
        pg.screenshot(path=str(SHOTS)+'/an_'+f.split('/')[-1]+'.png')
    print('ERRORS',errs[:10]); b.close()
