"""Capture the bundled EGit UI using a windowed Google Chrome and synthetic Git data."""
import base64
import functools
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import urlopen

import websocket

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SCENES = {
    "audit": ".commitMeta", "console-audit": "#commits .age",
    "mono": ".authorInfo", "console-paper": "#commits .age",
    "themes": ".authorInfo", "console-themes": "#commits .age",
    "settings": ".authorInfo", "authors": ".authorInfo",
    "history": ".commitMeta", "console": "#commits .age", "projects": ".commitMeta",
    "server": ".commitMeta", "changes": ".line[data-block]", "menu": ".line[data-block]",
    "compare": ".line[data-block]", "edit": ".commitMeta", "conflicts": ".fileTree .item",
    "console-conflicts": "#remaining", "original": ".commitMeta",
    "console-compare": "#commits .marker.to", "branches": ".commitMeta",
    "activity": ".commitMeta", "flow": ".commitMeta",
    "light": ".commitMeta", "portrait": ".commitMeta", "terminal-portrait": "#commits .age",
}
ACTIONS = {
    "flow": ("document.querySelector('#side [data-do=flow]').click()", "[data-hub=feature]"),
    "activity": ('''document.querySelector('.branchSignal').dispatchEvent(
        new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}))''', ".branchPopup time"),
    "mono": ("applyTheme('mono')", ".mono .authorInfo"),
    "console-paper": ("document.querySelector('#theme').value='Бело-чёрная'; document.querySelector('#theme').dispatchEvent(new Event('change'))", "[data-theme='Бело-чёрная'] #commits"),
    "themes": ("chooseTheme()", ".themeChoices [aria-pressed=true]"),
    "console-themes": ("document.querySelector('[data-field=theme]').click()", ".paletteGrid [aria-selected=true]"),
    "settings": ("shellPreferences()", ".shell-options .pStatus:not([hidden])"),
    "authors": ("authorProfiles(authorPath(),'alex@example.org')", ".authorBook .primaryAuthor"),
    "server": ("render('server')", ".hubLog .commit"),
    "conflicts": ("advanced('conflict',{file:'src/history.rs'})", "#remaining"),
    "edit": ("document.querySelector('[data-do=rewrite]').click()", ".rewriteForm"),
    "branches": ("document.querySelector('#context [data-do=branches]').click()", "#branchPicker .branchOptions button"),
    "menu": ("""document.querySelector('.fileTree .item').dispatchEvent(
        new MouseEvent('contextmenu',{bubbles:true,clientX:180,clientY:190}))""", ".fileMenu button"),
}


class StaticUI(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Chrome:
    def __init__(self, socket):
        self.socket = socket
        self.sequence = 0

    def send(self, method, **params):
        self.sequence += 1
        self.socket.send(json.dumps(dict(id=self.sequence, method=method, params=params)))
        while True:
            result = json.loads(self.socket.recv())
            if result.get("id") == self.sequence:
                if "error" in result:
                    raise RuntimeError(result["error"])
                return result["result"]

    def evaluate(self, expression):
        result = self.send("Runtime.evaluate", expression=expression, returnByValue=True, awaitPromise=True)
        if "exceptionDetails" in result:
            raise RuntimeError(result["exceptionDetails"])
        return result["result"].get("value")

    def ready(self, selector):
        for _ in range(100):
            if self.evaluate(f"document.readyState==='complete' && !!document.querySelector({json.dumps(selector)})"):
                return
            time.sleep(.1)
        raise RuntimeError((selector, self.evaluate("document.body.innerText.slice(0,320)")))

    def capture(self, url, lang, scene, output):
        portrait = scene.endswith("portrait")
        terminal = scene.startswith(("console", "terminal"))
        width, height = (1080, 1920) if portrait else (1920, 1080)
        self.send("Emulation.setDeviceMetricsOverride", width=width, height=height, deviceScaleFactor=1, mobile=False)
        page = "terminal" if terminal else "index"
        self.send("Page.navigate", url=f"{url}/{page}.html?lang={lang}&scene={scene}")
        self.ready(SCENES[scene])
        if scene == 'history':
            self.ready('.authorInfo .avatar.loaded')
            self.ready('.logRow .avatar.loaded')
        elif scene == 'console':
            self.ready('#commits .avatar.loaded')
        if terminal and self.evaluate("getComputedStyle(document.querySelector('#diff')).fontSize") != '14px':
            raise RuntimeError(f"Unexpected compact diff font size in {scene}")
        if scene in ('projects', 'light', 'activity', 'audit'):
            self.evaluate("document.querySelector('#side [data-do=catalog]').click()")
            self.ready('.repoLine.active .repoTitle')
            self.ready('.repoLine .branchSignal')
            self.ready('.repoLine time[data-tip]:not(:empty)')
            self.evaluate("document.querySelector('.repoLine.active input').click()")
            self.ready('.repoLine.active input:checked')
            if not self.evaluate('''['changes','history','flow'].every(key=>
                document.querySelector('#side [data-do='+key+']')?.offsetWidth) &&
                [...document.querySelectorAll('.repoLine[data-row]')].every(row=>
                    row.querySelector('time[data-tip]')?.textContent.trim())'''):
                raise RuntimeError(f"Incomplete navigation or missing activity dates in {scene}")
        if scene in ('audit','console-audit'):
            self.evaluate("openProjectAudit('D:/Demo/Atlas')")
            self.ready('.projectAudit .auditMetrics')
            self.ready('.projectAudit [data-copy]:not([hidden])')
            if self.evaluate("document.querySelectorAll('.projectAudit .auditSection').length") != 6:
                raise RuntimeError('Incomplete project audit')
        if scene in ACTIONS:
            action, selector = ACTIONS[scene]
            self.evaluate(action)
            self.ready(selector)
        if scene == 'console-conflicts':
            self.evaluate("run('zoom')")
            self.ready('body.zoom #resolution')
        if scene in ('conflicts', 'console-conflicts'):
            if not self.evaluate(r'''(()=>{
                const pane=document.querySelector('.conflictWorkspace');
                const fields=pane.querySelectorAll('textarea');
                return fields.length===4 && pane.scrollWidth<=pane.clientWidth+1 &&
                    [...fields].every(field=>field.offsetWidth>150 && getComputedStyle(field).color!=='rgba(0, 0, 0, 0)');
            })()'''):
                raise RuntimeError(f"Clipped conflict workspace in {scene}")
        if scene in ("themes", "console-themes"):
            expected = 55 if scene == "themes" else 54
            if self.evaluate("document.querySelectorAll('.paletteHeading').length") != 2 or self.evaluate(
                "document.querySelectorAll('.themeChoices button,.paletteGrid [role=option]').length"
            ) != expected:
                raise RuntimeError(f"Incomplete theme picker in {scene}")
        self.evaluate("""(async()=>{
          await document.fonts.ready;
          await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1)
            .map(a=>a.finished.catch(()=>{})));
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
        })()""")
        if scene in ("history", "console", "original", "portrait", "terminal-portrait"):
            valid = self.evaluate(r"""Array.from(document.querySelectorAll('.logRow .entry>small,#commits .age'))
              .filter(e=>e.clientWidth).filter(e=>/\d\d:\d\d:\d\d/.test(e.textContent) &&
                e.scrollWidth<=e.clientWidth+1).length""")
            if valid < 10:
                raise RuntimeError(f"Missing or clipped timestamps in {scene}")
        if self.evaluate("document.documentElement.lang.split('-')[0]") != lang:
            raise RuntimeError("Unexpected UI language")
        image = self.send("Page.captureScreenshot", format="jpeg", quality=94, fromSurface=True)
        (output / (scene + ".jpg")).write_bytes(base64.b64decode(image["data"]))
        print(lang, scene, flush=True)
        if scene in ('history','console'):
            count = self.evaluate("document.querySelector('#matches,#remote').textContent")
            if '300 / 625' not in count:
                raise RuntimeError(f"Unexpected history count {count}")
        if scene == 'history':
            self.history_frames(output, lang)

    def history_frames(self, output, lang):
        def save(name):
            self.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
            image = self.send("Page.captureScreenshot", format="jpeg", quality=94, fromSurface=True)
            (output/(name+".jpg")).write_bytes(base64.b64decode(image["data"]))

        self.evaluate('''document.querySelector('[data-ref-name="develop"]').dispatchEvent(
          new MouseEvent('contextmenu',{bubbles:true,clientX:440,clientY:142}))''')
        self.ready('.commitMenu button')
        save('actions')
        self.evaluate('''closeHistoryMenu();
          document.querySelector('.timeline .scroll').scrollTop=1e7''')
        self.ready('#rows .logRow:nth-of-type(500)')
        if '600 / 625' not in self.evaluate("document.querySelector('#matches').textContent"):
            raise RuntimeError('Second page not loaded')
        query = 'импорт патча' if lang=='ru' else 'patch import'
        self.evaluate('''const field=document.querySelector('#needle');
          field.value='''+json.dumps(query)+''';field.dispatchEvent(new Event('input'))''')
        self.ready('#rows .logRow.current .entry')
        if '1 (625 / 625)' not in self.evaluate("document.querySelector('#matches').textContent"):
            raise RuntimeError('Expected exactly one match on the last page')
        save('search')


def capture(output):
    with tempfile.TemporaryDirectory() as work:
        ui = Path(work)/"ui"
        profile = Path(work)/"profile"
        shutil.copytree(ROOT/"crates/gui/ui", ui)
        fixture = (HERE/"demo.json").read_text("utf8")
        logo = base64.b64encode((ROOT/"crates/gui/icons/icon.png").read_bytes()).decode("ascii")
        (ui/"bridge.js").write_text(
            "window.galleryData="+fixture+";\nwindow.demoAvatar='data:image/png;base64,"+logo+"';\n"
            +(HERE/"bridge.js").read_text("utf8"), "utf8")
        handler = functools.partial(StaticUI, directory=str(ui))
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f"http://127.0.0.1:{server.server_port}"
            chrome = os.environ.get("CHROME_BIN", "google-chrome")
            with subprocess.Popen([chrome, "--remote-debugging-port=0", f"--user-data-dir={profile}",
                                   "--no-first-run", "--no-default-browser-check", "--disable-background-networking",
                                   "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
                                   "about:blank"]) as process:
                try:
                    port_file = profile/"DevToolsActivePort"
                    for _ in range(200):
                        if port_file.exists():
                            break
                        time.sleep(.1)
                    port = int(port_file.read_text().splitlines()[0])
                    with urlopen(f"http://127.0.0.1:{port}/json/list", timeout=10) as response:
                        page = next(p for p in json.load(response) if p["type"]=="page")
                    socket = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=25, suppress_origin=True)
                    client = Chrome(socket)
                    client.send("Page.bringToFront")
                    for lang in ("en", "ru"):
                        folder = output/"ru" if lang=="ru" else output
                        folder.mkdir(parents=True, exist_ok=True)
                        for scene in SCENES:
                            client.capture(url, lang, scene, folder)
                    client.send("Browser.close")
                finally:
                    server.shutdown()
                    if process.poll() is None:
                        try:
                            process.wait(timeout=3)
                        except subprocess.TimeoutExpired:
                            process.kill()


if __name__ == "__main__":
    import sys
    capture(Path(sys.argv[1]))
