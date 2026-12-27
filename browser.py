"""Exercise only the staged build or its exact hosted counterpart."""
from contextlib import contextmanager
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright, expect
from release import ROOT, WEB, get, stage

SLUG = "catchblend"


@contextmanager
def website(live):
    if live:
        yield f"https://loaff123.github.io/{SLUG}/"
        return
    with tempfile.TemporaryDirectory() as d:
        stage(Path(d)/SLUG)
        handler = partial(SimpleHTTPRequestHandler, directory=d)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            try:
                yield f"http://127.0.0.1:{server.server_port}/{SLUG}/"
            finally:
                server.shutdown()
                t.join()


def exercise(browser, url, dest, width, height):
    ctx = browser.new_context(viewport={"width": width, "height": height}, accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(6000)
    loc = page.locator
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type in ('warning','error') else None)
    ctx.on('request', lambda r: requests.append((r.method,r.url)))
    ctx.on('requestfailed', lambda r: errors.append(r.url))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)

    def size():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
        assert not page.evaluate("""()=>[...document.querySelectorAll('button,select,input,textarea')]
          .filter(e=>e.getClientRects().length && !(e.textContent.trim() || e.getAttribute('aria-label') || e.labels?.length))
          .map(e=>e.outerHTML)""")

    def shot(lang):
        size()
        page.mouse.move(1,1)
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=dest/f"{lang}-{width}.png",full_page=True)

    page.goto(url)
    expect(loc('#banner')).to_contain_text('4.12 mm')
    page.reload()
    expect(loc('#grid button')).to_have_count(24)
    expect(loc('#grid .dry')).to_have_count(6)
    expect(loc('#banner')).to_contain_text('689 L')
    shot('en')
    count=len(requests)
    ctx.set_offline(True)
    loc('#lang').click()
    expect(loc('#banner')).to_contain_text('达到目标')
    shot('zh')
    loc('#lang').click()
    for btn in loc('#downloads button').all():
        with page.expect_download() as event:
            btn.click()
        d=event.value
        assert d.path().read_bytes()==(dest/'cli'/d.suggested_filename).read_bytes()
    loc('#scenario').select_option('0')
    expect(loc('#mapNote')).to_contain_text('5.15 mm')
    loc('#grid button').first.focus()
    page.keyboard.press('Tab')
    page.keyboard.press('Enter')
    expect(loc('#point')).to_contain_text('Can 2 ')
    loc('#minimum').click()
    expect(loc('#banner')).to_contain_text('586 L')
    loc('#litres').focus()
    page.keyboard.press('ArrowLeft')
    expect(loc('#banner')).to_contain_text('Below goal')
    expect(loc('#limit')).to_contain_text('585 / 690')
    loc('#methods button').nth(1).click()
    expect(loc('#banner')).to_contain_text('552 L')
    loc('#same').click()
    expect(loc('#banner')).to_contain_text('3.33 mm')
    expect(loc('#banner')).to_contain_text('552 L')
    loc('#methods button').nth(2).click()
    expect(loc('#same')).to_contain_text('677 L')
    loc('#same').click()
    expect(loc('#banner')).to_contain_text('4.06 mm')
    loc('#restore').click()
    loc('#runs input').nth(2).fill('20')
    expect(loc('#downloads button').first).to_be_disabled()
    loc('#lang').click()
    expect(loc('#runs input').nth(2)).to_have_value('20')
    loc('#lang').click()
    loc('#audit').click()
    expect(loc('#auditInfo')).to_contain_text('+47 L')
    expect(loc('#banner')).to_contain_text('Over limits')
    with page.expect_download() as event:
        loc('#downloads button').last.click()
    assert event.value.path().read_bytes()==get('evidence/rejected.json')
    loc('#sample').select_option('blocked')
    expect(loc('#minimum')).to_be_disabled()
    expect(loc('#reach')).to_contain_text('short')
    loc('#sample').select_option('outage')
    expect(loc('#banner')).to_contain_text('1.13 mm')
    loc('#edit').click()
    size()
    loc('#zones textarea').first.fill('1,2')
    loc('#apply').click()
    expect(loc('#invalid')).to_contain_text('Z1')
    loc('#add').click()
    loc('#remove').click()
    loc('#file').set_input_files(ROOT/'examples/broken.json')
    expect(loc('#invalid')).to_contain_text('Invalid · Z1 depth × 20')
    loc('#file').set_input_files(dest/'cli'/'input.json')
    expect(loc('#banner')).to_contain_text('689 L')
    loc('#edit').click()
    loc('#loss').fill('0')
    loc('#apply').click()
    expect(loc('#source')).to_contain_text('deliver 0% less')
    loc('#sample').select_option('field')
    expect(loc('#banner')).to_contain_text('689 L')
    loc('#sample').select_option('custom')
    expect(loc('#source')).to_contain_text('deliver 0% less')
    for inp in loc('#runs input').all():
        inp.fill('22')
    loc('#audit').click()
    expect(loc('#auditInfo')).to_contain_text('wet cells')
    expect(loc('#auditInfo')).to_contain_text('Z4 +2 min')
    expect(loc('#auditInfo')).to_contain_text('+828 L')
    loc('#edit').click()
    tiny = b'{"rows":2,"cols":2,"loss":2,"test":60,"budget":1,"ceiling":5,"target":1,"zones":[{"max":1,"flow":1,"depth":[61,61,61,61]}]}'
    loc('#file').set_input_files(dict(name='tiny.json',mimeType='application/json',buffer=tiny))
    expect(loc('#reach')).to_contain_text('under 0.0001')
    expect(loc('#minimum')).to_be_disabled()
    loc('#guide').click()
    expect(loc('#reading')).to_contain_text('54.0%')
    loc('#volumes').fill('1,2,3')
    loc('#measure').click()
    expect(loc('#reading')).to_contain_text('4–256')
    loc('#reset').click()
    expect(loc('#reading')).to_contain_text('54.0%')
    size()
    assert len(requests)==count
    ctx.set_offline(False)
    assert all(m=='GET' and u.startswith(url) and u[len(url):] in WEB+[''] for m,u in requests),requests
    assert not errors,errors
    if width==1366:
        # Use the same browser network stack for verification. A separate
        # APIRequestContext can have different DNS and proxy routing.
        assets=ctx.new_page()
        for name in WEB:
            if name=='.nojekyll':
                continue
            resp=assets.goto(url+('' if name=='index.html' else name),wait_until='load')
            assert resp.ok and sha256(resp.body()).digest()==sha256(get(name)).digest(),name
        assets.close()
        assert not errors,errors
    ctx.close()
    print('PASS',width,height,'assets, layout, keyboard, both languages, field, budget, edits, CSV, downloads',flush=True)


if __name__=='__main__':
    if not __debug__:
        sys.exit('Assertions required')
    dest=Path(sys.argv[1]).resolve()
    dest.mkdir()
    subprocess.run(['node','cli.mjs','export','examples/field.json',dest/'cli'],
                   cwd=ROOT,check=True,stdout=subprocess.DEVNULL)
    with website('--live' in sys.argv) as url, sync_playwright() as p:
        browser=p.chromium.launch(executable_path=shutil.which('chromium'))
        print(url,browser.version,flush=True)
        for dims in [(1366,900),(390,844),(320,720),(768,1024)]:
            exercise(browser,url,dest,*dims)
        if '--live' not in sys.argv:
            # Simulate an unavailable worker once, then verify recovery without a reload.
            failed=browser.new_page()
            failed.add_init_script("""const Original=Worker; window.Worker=class extends Original {
              constructor(...a){ window.Worker=Original; throw new Error('injected') }
            }""")
            failed.goto(url)
            expect(failed.locator('#status')).to_contain_text('Retry')
            failed.locator('#sample').select_option('outage')
            expect(failed.locator('#banner')).to_contain_text('1.13')
            failed.close()
            print('PASS simulated worker startup failure and retry')
        browser.close()
