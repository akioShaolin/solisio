"""Verifica a distribuição pronta em duas sessões limpas do Edge, sem importar uma grade."""
import argparse
import csv
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import threading
import time
from urllib.request import urlopen
from zipfile import ZipFile

from websocket import create_connection

ROOT = Path(__file__).resolve().parent


def solar_reference(originals):
    with (originals / "GLOBAL_HORIZONTAL/global_horizontal_means.csv").open() as source:
        rows = csv.DictReader(source, delimiter=";")
        points = [[r["ID"], float(r["LAT"]), float(r["LON"])] for r in rows]
    with (originals / "DIRECT_NORMAL/direct_normal_means.csv").open() as source:
        dni = next(r for r in csv.DictReader(source, delimiter=";") if r["ID"] == "10341")
    assert len(points) == 72272 and dni["JAN"] == "4456"
    return points


@contextmanager
def static_preview(html):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != "/solisio.html":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)

        def log_message(self, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/solisio.html"
        finally:
            server.shutdown()
            thread.join()


class Browser:
    def __init__(self, port):
        self.port = port
        target = next(p for p in self.tabs() if p["url"] == "about:blank")
        self.target_id = target["id"]
        self.initial_pages = set()
        self.other_pages = []
        self.navigations = []
        self.ws = create_connection(target["webSocketDebuggerUrl"], timeout=150, suppress_origin=True)
        self.sequence = 0

    def tabs(self):
        with urlopen(f"http://127.0.0.1:{self.port}/json/list", timeout=3) as reply:
            return [p for p in json.load(reply) if p["type"] == "page"]

    def call(self, method, params):
        self.sequence += 1
        self.ws.send(json.dumps({"id": self.sequence, "method": method, "params": params}))
        while True:
            response = json.loads(self.ws.recv())
            if response.get("id") == self.sequence:
                if "error" in response:
                    raise RuntimeError(response["error"])
                return response["result"]
            if response.get("method") == "Target.targetCreated":
                target = response["params"]["targetInfo"]
                if target["type"] == "page" and target["targetId"] not in self.initial_pages:
                    self.other_pages.append(target["url"])
            if response.get("method") == "Page.frameNavigated":
                frame = response["params"]["frame"]
                if "parentId" not in frame:
                    self.navigations.append(frame["url"])

    def evaluate(self, expression):
        reply = self.call("Runtime.evaluate", {
            "expression": expression, "awaitPromise": True,
            "returnByValue": True, "userGesture": True
        })
        if "exceptionDetails" in reply:
            raise AssertionError(reply["result"].get("description", reply["exceptionDetails"]))
        return reply["result"].get("value")


@contextmanager
def fresh_browser(edge):
    with TemporaryDirectory(prefix="solisio-verificacao-") as directory:
        profile = Path(directory) / "perfil"
        process = subprocess.Popen([str(edge), "--headless", "--disable-gpu", "--no-first-run",
                                    "--disable-extensions", "--remote-debugging-port=0",
                                    "--user-data-dir=" + str(profile), "about:blank"],
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            deadline = time.monotonic() + 40
            while time.monotonic() < deadline:
                try:
                    port = (profile / "DevToolsActivePort").read_text().splitlines()[0]
                    browser = Browser(port)
                    break
                except (OSError, IndexError, StopIteration):
                    time.sleep(.1)
            else:
                raise TimeoutError("O Edge não abriu a sessão de teste.")
            try:
                yield browser
            finally:
                browser.ws.close()
        finally:
            process.terminate()
            process.wait(timeout=15)


def verify_excel(text):
    """Cola o TSV efetivamente copiado pelo Edge e confere tipos e fórmulas no Excel."""
    import win32clipboard
    import win32com.client

    excel = win32com.client.DispatchEx("Excel.Application")
    workbook = None
    try:
        excel.Visible = False
        excel.DisplayAlerts = False
        excel.UseSystemSeparators = False
        excel.DecimalSeparator = ","
        excel.ThousandsSeparator = "."
        workbook = excel.Workbooks.Add()
        sheet = workbook.Worksheets(1)
        win32clipboard.OpenClipboard()
        try:
            win32clipboard.EmptyClipboard()
            win32clipboard.SetClipboardText(text, win32clipboard.CF_UNICODETEXT)
        finally:
            win32clipboard.CloseClipboard()
        sheet.Paste(Destination=sheet.Range("A1"))
        assert sheet.UsedRange.Rows.Count == 14 and sheet.UsedRange.Columns.Count == 2
        sheet.Range("D1").Formula = "=B2*2"
        sheet.Range("D2").Formula = "=COUNT(B2:B14)"
        excel.Calculate()
        assert abs(sheet.Range("D1").Value2 - 11.646) < 1e-10
        assert sheet.Range("D2").Value2 == 13
        print("Excel: ponto 10163, 14 linhas, 2 colunas, 13 números, B2*2 = 11,646.")
    finally:
        if workbook is not None:
            workbook.Close(SaveChanges=False)
        excel.Quit()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originais", type=Path)
    parser.add_argument("edge", type=Path)
    parser.add_argument("--html", type=Path, default=ROOT / "solisio.html")
    parser.add_argument("--inclinado", type=Path, help="Confere também a referência no ZIP oficial.")
    parser.add_argument("--excel", action="store_true", help="Verifica a colagem em uma pasta temporária.")
    args = parser.parse_args()
    points = solar_reference(args.originais)
    if args.inclinado:
        with ZipFile(args.inclinado) as atlas:
            with atlas.open("TILTED_LATITUDE/tilted_latitude_means.csv") as source:
                rows = csv.DictReader(io.TextIOWrapper(source, encoding="utf-8-sig"), delimiter=";")
                row = next(r for r in rows if r["ID"] == "10341")
                assert (row["JAN"], row["ANNUAL"]) == ("5245", "5423")
    ui = (ROOT / "verify_ui.js").read_text(encoding="utf-8")
    html = args.html.resolve()
    with static_preview(html.read_bytes()) as http_url:
        for width, url in ((1200, html.as_uri()), (390, http_url)):
            with fresh_browser(args.edge) as browser:
                browser.call("Emulation.setDeviceMetricsOverride", {
                    "width": width, "height": 900, "deviceScaleFactor": 1, "mobile": False})
                browser.call("Page.navigate", {"url": url})
                deadline = time.monotonic() + 30
                while time.monotonic() < deadline:
                    if browser.evaluate("document.readyState === 'complete' && typeof refresh === 'function'"):
                        break
                    time.sleep(.1)
                else:
                    raise TimeoutError("O HTML não inicializou.")
                browser.call("Page.bringToFront", {})
                browser.initial_pages = {tab["id"] for tab in browser.tabs()}
                browser.call("Target.setDiscoverTargets", {"discover": True})
                browser.call("Page.enable", {})
                browser.call("Browser.grantPermissions", {"permissions": [
                    "clipboardReadWrite", "clipboardSanitizedWrite"]})
                report = browser.evaluate(f"({ui})({json.dumps(points, separators=(',', ':'))})")
                assert browser.evaluate("location.href") == url
                tabs = browser.tabs()
                assert {tab["id"] for tab in tabs} == browser.initial_pages, tabs
                assert not browser.other_pages, browser.other_pages
                assert all(page == url for page in browser.navigations), browser.navigations
                copied = report.pop("copied")
                print(f"{url.split(':')[0]} / {width} px: sem nova aba, URL preservada, "
                      f"{json.dumps(report, ensure_ascii=False)}", flush=True)
                if args.excel and width == 1200:
                    verify_excel(copied)


if __name__ == "__main__":
    main()
