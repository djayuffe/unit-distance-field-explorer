import time
"""Runs the Proof tab (de Grey graph, χ ≥ 5) in a headless browser; takes about 2 minutes."""
import pathlib
from playwright.sync_api import sync_playwright
INDEX=(pathlib.Path(__file__).resolve().parent.parent/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(INDEX); pg.wait_for_function("S.stats.alpha!==undefined",timeout=60000)
    pg.click('#tabs >> text=Proof'); t=time.time(); pg.click('#prove'); pg.wait_for_function("!document.querySelector('#prove').disabled",timeout=570000)
    print('proof',round(time.time()-t,1)); print(pg.inner_text('#proof')); print(errs); b.close()
