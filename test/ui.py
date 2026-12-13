"""Interactive UI test: charts, keyboard, graph search and details panel, export dialogs, help, directions hover,
dataset filter/sort/benchmark, proof progress chart, gallery. Usage: python3 test/ui.py"""
import time,sys,pathlib
INDEX=(pathlib.Path(__file__).resolve().parent.parent/'index.html').as_uri()
OUT=pathlib.Path(__file__).resolve().parent/'out'
OUT.mkdir(exist_ok=True)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); ctx.grant_permissions(['clipboard-read','clipboard-write'])
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGE '+str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto(INDEX)
    wait=lambda js,t=60000:pg.wait_for_function(js,timeout=t)
    txt=lambda s:pg.inner_text(s).replace('\n',' ')
    wait("S.g && S.stats.alpha!==undefined")
    # analysis: spectrum, solve, chart modes, table view, keyboard on chart
    pg.click('#tabs >> text="Analysis"'); pg.click('[data-bound=spectrum]'); wait("S.spectrum"); pg.wait_for_timeout(500)
    pg.click('#solve'); wait("/proven|Time limit/.test(document.querySelector('#solvemsg').textContent)"); print('solve',txt('#solvemsg'))
    pg.click('#ch-degree >> text="Tail, log–log"'); pg.wait_for_timeout(300)
    pg.click('#ch-spectrum >> text="Table"'); pg.wait_for_timeout(300)
    pg.focus('#ch-colour .chart-fig'); pg.keyboard.press('ArrowRight'); pg.keyboard.press('ArrowRight'); print('kbd tip',txt('#ch-colour .chart-tip'))
    pg.hover('#ch-hop .chart-fig',position={'x':200,'y':120}); print('hover tip',txt('#ch-hop .chart-tip'))
    pg.screenshot(path=str(OUT)+'/a2.png',full_page=False)
    pg.mouse.wheel(0,700); pg.wait_for_timeout(400); pg.screenshot(path=str(OUT)+'/a3.png')
    # graph: colour modes, search, inspector, help, export
    pg.click('#tabs >> text="Graph"')
    for m in ['core','clustering','degree','exact']:
        pg.select_option('#cmode',m); pg.wait_for_timeout(250)
    pg.fill('#gsearch','17'); pg.press('#gsearch','Enter'); pg.wait_for_timeout(800); print('find',txt('#gfind'),'pin',pg.evaluate("S.pin"),'inspector',txt('#inspector')[:120])
    pg.select_option('#emode','direction'); pg.wait_for_timeout(500); pg.screenshot(path=str(OUT)+'/g2.png')
    pg.click('summary >> text="View ▾"'); pg.fill('#vsize','2'); pg.dispatch_event('#vsize','input'); pg.select_option('#labels','on'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT)+'/g3.png')
    pg.click('#exportpng'); wait("document.querySelector('#exportdlg').open"); pg.wait_for_timeout(500); pg.screenshot(path=str(OUT)+'/g4.png'); print('png',txt('#exportbody')[:120]); pg.click('#exportclose')
    pg.click('summary >> text="View ▾"'); pg.click('#exportsvg'); wait("document.querySelector('#exportdlg').open"); print('svg',txt('#exportbody')[-90:]); pg.click('#exportclose')
    pg.keyboard.press('Escape'); pg.click('#gc',position={'x':10,'y':10}); pg.keyboard.press('?'); pg.wait_for_timeout(300); print('help open',pg.evaluate("document.querySelector('#help').open")); pg.screenshot(path=str(OUT)+'/help.png'); pg.keyboard.press('Escape')
    # directions hover
    pg.click('#tabs >> text="Directions"'); pg.wait_for_timeout(500); g=pg.evaluate("S.dirGeom"); r=pg.locator('#dc').bounding_box(); d=pg.evaluate("S.sorted[0]")
    pg.mouse.move(r['x']+g['cx']+d['xVal']*g['R']*.8, r['y']+g['cy']-d['yVal']*g['R']*.8); pg.wait_for_timeout(300); print('dir tip',txt('#dtip')[:80])
    # datasets: filter, sort, short benchmark
    pg.click('#tabs >> text="Datasets"'); pg.fill('#dq','grey'); pg.wait_for_timeout(200); print('filtered rows',pg.locator('#dtab tbody tr').count())
    pg.fill('#dq',''); pg.fill('#bms','1'); pg.click('#bench'); wait("/Done|Stopped/.test(document.querySelector('#benchmsg').textContent)",300000); print('bench',txt('#benchmsg'),txt('#dtiles'))
    pg.click("#dtab thead button:has-text(\"time\")"); pg.click("#dtab thead button:has-text(\"time\")"); pg.wait_for_timeout(200); print('sorted first',txt('#dtab tbody tr:first-child')[:80])
    pg.screenshot(path=str(OUT)+'/d2.png')
    # proof: run 12 s then stop
    pg.click('#tabs >> text="Proof"'); pg.click('#prove'); pg.wait_for_timeout(14000); print('jobs',txt('#jobs')); pg.screenshot(path=str(OUT)+'/p2.png'); pg.click('#proofstop'); pg.wait_for_timeout(300); print('proof',txt('#proof')[-140:])
    # gallery compute all
    pg.click('#tabs >> text="Layouts"'); pg.click('#renderall'); wait("/Done|Stopped|Every/.test(document.querySelector('#galmsg').textContent)",200000); print('gallery',txt('#galmsg')); pg.screenshot(path=str(OUT)+'/gal3.png')
    print('ERR',errs[:20]); b.close()
