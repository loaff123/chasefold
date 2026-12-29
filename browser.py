"""Run the same interaction tests on a staged project subpath and the published site."""
import argparse
import subprocess
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import sys
import tempfile
from threading import Thread
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path(__file__).resolve().parent))
from release import WEB, ROOT, get
from reference import check as verify


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def check(browser,url,w,h,out):
    errors=[]
    seen=set()

    def open_page():
        page=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<=390)
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type in ('warning','error') else None)
        page.on('requestfailed',lambda r:errors.append(r.url) if r.failure!='net::ERR_ABORTED' else None)
        page.on('response',lambda r:seen.add(r.url) if r.ok or r.status==304 else errors.append(str(r.status)))
        return page,page.locator

    page,L=open_page()

    def click(id):
        L('#'+id).click()

    def layout():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors

    club=json.loads(get('examples/club.json'))
    def download(id):
        with page.expect_download() as d:
            click(id)
        return d.value.path().read_bytes()

    def validate(job):
        case=download('file')
        assert json.loads(case)==job
        data=download('json')
        report=json.loads(data)
        assert report['job']==job and verify(report)
        with tempfile.TemporaryDirectory() as d:
            inp=Path(d)/'input.json'
            inp.write_bytes(case)
            for op,actual in [('plan',data),('csv',download('csv'))]:
                assert actual==subprocess.check_output(['node','cli.mjs',op,str(inp)],cwd=ROOT)
        layout()

    def ready():
        expect(L('#title')).to_have_text('Chase planner')
        expect(L('#stats')).to_contain_text('362')
        expect(L('#trail span')).to_have_count(8)
        expect(L('#table tbody tr')).to_have_count(6)
        layout()

    def snap(lang):
        page.evaluate('scrollTo(0,0)')
        page.mouse.move(0,0)
        page.screenshot(path=out/f'{lang}-{w}.png',full_page=True)

    page.goto(url,wait_until='networkidle')
    ready()
    snap('en')
    validate(club)
    L('#pick171').press('Enter')
    expect(L('#detail h2')).to_have_text('Finish on 171')
    expect(L('#trail span')).to_have_count(7)
    L('#detail summary').press('Space')
    expect(L('#detail')).to_contain_text('41/3120')
    layout()
    click('play')
    expect(L('#readout')).to_contain_text('138')
    expect(L('#detail h2')).to_have_text('Finish on 171')
    click('undo')
    ready()
    click('lang')
    expect(L('html')).to_have_attribute('lang','zh-Hans')
    expect(L('#title')).to_have_text('板球追分推演')
    snap('zh')
    click('help')
    expect(L('#guide')).to_be_visible()
    page.keyboard.press('Escape')
    click('shot0')
    validate(dict(club,balls=102))
    click('reset')
    click('lang')
    for shot in (6,6,6,4,4,4,4,6):
        click('shot'+str(shot))
    expect(L('#terminal')).to_contain_text('Won and ahead')
    for sel in ('#detail','#file','#play','#json','#matrix'):
        expect(L(sel)).to_be_hidden()
    click('undo')
    expect(L('#shot2')).to_be_disabled()
    click('shot1')
    expect(L('#terminal')).to_contain_text('did not pass')
    click('reset')
    ready()
    L('#sample').select_option('cup')
    expect(L('#detail')).to_contain_text('Even six')
    expect(L('#stats strong').first).to_have_text('0')
    validate(json.loads(get('examples/cup.json')))
    click('edit')
    L('#quota').fill('0')
    click('apply')
    expect(L('#invalid')).to_be_visible()
    L('#load').set_input_files(ROOT/'evidence/damaged.json')
    expect(L('#invalid')).to_contain_text('Invalid input')
    L('#load').set_input_files(ROOT/'examples/club.json')
    expect(L('#balls')).to_have_value('101')
    L('#runs').fill('133')
    L('#us0').fill('418')
    click('apply')
    expect(L('#trade')).to_contain_text('more sixes')
    validate(dict(club,runs=133,us=[418,360,430,360]))
    click('edit')
    big=json.loads(get('evidence/benchmark.json'))['stress'][1]['job']
    L('#load').set_input_files(dict(name='big.json',mimeType='application/json',buffer=json.dumps(big).encode()))
    expect(L('#quota')).to_have_value('300')
    click('apply')
    expect(L('#stats')).to_contain_text('231 digits')
    layout()
    click('lang')
    layout()
    page.reload(wait_until='networkidle')
    ready()
    assert all(url+f in seen for f in WEB if f not in ('.nojekyll','LICENSE','index.html'))
    assert all(u.startswith(url) for u in seen),seen
    assert not errors,errors
    page.close()
    print('PASS',w,h,'EN ZH, keyboard, play, undo, terminal, World Cup, imports, downloads, independent audit, stress, reload, console',flush=True)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('output',type=Path)
    ap.add_argument('--live',action='store_true')
    args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=False)
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        if args.live:
            url='https://loaff123.github.io/chasefold/'
        else:
            stage=Path(temp)/'chasefold'
            stage.mkdir()
            for f in WEB:
                (stage/f).parent.mkdir(exist_ok=True,parents=True)
                shutil.copyfile(ROOT/f,stage/f)
            srv=ThreadingHTTPServer(('127.0.0.1',0),lambda *a:Quiet(*a,directory=temp))
            Thread(target=srv.serve_forever,daemon=True).start()
            url=f'http://127.0.0.1:{srv.server_port}/chasefold/'
        for f in WEB:
            if f!='.nojekyll':
                with urlopen(url+('' if f=='index.html' else f),timeout=25) as r:
                    assert r.read()==get(f),f
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        if not args.live:
            p=browser.new_page()
            p.route('**/examples/club.json',lambda route:route.fulfill(status=200,body='broken'))
            p.goto(url)
            expect(p.locator("#error")).to_contain_text("Examples unavailable")
            expect(p.locator('#edit')).to_be_disabled()

            p.unroute('**/examples/club.json')
            p.reload()
            expect(p.locator('#stats')).to_contain_text('362')
            p.close()
        print(url,browser.version,flush=True)
        for w,h in [(1366,900),(390,844),(320,720),(768,1024)]:
            check(browser,url,w,h,args.output)
        browser.close()
        if not args.live:
            srv.shutdown()
            srv.server_close()


if __name__=='__main__':
    main()
