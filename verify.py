"""Verificação local no Edge com a grade histórica, fora do Git."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
from zipfile import ZipFile

parser = argparse.ArgumentParser()
parser.add_argument("originais", type=Path)
parser.add_argument("edge", type=Path)
parser.add_argument("--inclinado", type=Path)
args = parser.parse_args()
tilt = ""
if args.inclinado:
    with ZipFile(args.inclinado) as atlas:
        tilt = atlas.read("TILTED_LATITUDE/tilted_latitude_means.csv").decode("utf-8")
root = Path(__file__).resolve().parent
horizontal = (args.originais / "GLOBAL_HORIZONTAL/global_horizontal_means.csv").read_text()
dni = (args.originais / "DIRECT_NORMAL/direct_normal_means.csv").read_text()
assert next(row for row in dni.splitlines() if row.startswith("10341;")).split(";")[5] == "4456"
test = r"""
<script>
(async () => {
  function equal(actual, expected) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw Error(JSON.stringify({actual, expected}));
    }
  }
  try {
    const fixture = document.getElementById("fixture").textContent;
    const parsed = readSolar(fixture, "horizontal");
    const seat = seats.get("350550");
    equal(seat.slice(1), ["SP", "Barretos", -20.55, -48.56]);
    const matches = nearby(parsed.index, seat[3], seat[4]);
    equal(matches.map(x => x.point.id), ["10341","10163","10340","10162","10342","10164"]);
    equal(Math.round(matches[0].metres * 100), 559899);
    const exhaustive = [...parsed.index.values()].flat().filter(point => {
      return distance(seat[3],seat[4],point.lat,point.lon) <= 15000;
    }).map(point => point.id).sort();
    equal(exhaustive, matches.map(x => x.point.id).sort());
    equal(nearby(parsed.index, 0, -30), []);
    const metres = 6378137;
    const rim = delta => ({lat: 0, lon: degrees((15000 + delta) / metres), id: String(delta)});
    const rimIndex = new Map([[0, [rim(-0.01), rim(0), rim(0.01)]]]);
    equal(nearby(rimIndex, 0, 0).map(x => x.point.id), ["-0.01","0"]);
    const twins = new Map([[0, [{id:"b",lat:0,lon:0},{id:"a",lat:0,lon:0}]]]);
    equal(nearby(twins, 0, 0).map(x => x.point.id), ["a","b"]);
    equal(normalize("São João"), "sao joao");
    equal(municipalities.some(city => city[3] > 0), true);
    equal(new Set(municipalities.filter(city => city[2] === "Bom Jesus").map(city => city[1])).size > 1, true);

    $("uf").value = "SP";
    fillCities();
    $("city").value = "350550";
    const file = new File([fixture], "global_horizontal_means.csv");
    const data = new DataTransfer();
    data.items.add(file);
    $("file").files = data.files;
    $("file").dispatchEvent(new Event("change"));
    $("mode").value = "wind";
    fillMetrics();
    await new Promise(resolve => setTimeout(resolve, 100));
    equal(selection.datasets.size, 0);
    equal($("result").hidden, true);
    $("mode").value = "solar";
    fillMetrics();
    const retry = new DataTransfer();
    retry.items.add(file);
    $("file").files = retry.files;
    $("file").dispatchEvent(new Event("change"));
    for (let count = 0; count < 100 && $("result").hidden; count++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    if ($("result").hidden) throw Error($("status").textContent);
    equal($("values").rows[0].cells[1].textContent, "5,807");
    equal($("values").rows[12].cells[1].textContent, "5,194");
    const tiltFixture = document.getElementById("tilt-fixture").textContent;
    if (tiltFixture) {
      $("metric").value = "tilt";
      refresh();
      const tiltFile = new DataTransfer();
      tiltFile.items.add(new File([tiltFixture], "tilted_latitude_means.csv"));
      $("file").files = tiltFile.files;
      $("file").dispatchEvent(new Event("change"));
      for (let count = 0; count < 100 && $("result").hidden; count++) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      if ($("result").hidden) throw Error($("status").textContent);
      equal($("values").rows[0].cells[1].textContent, "5,245");
      equal($("values").rows[12].cells[1].textContent, "5,423");
      equal($("source").textContent.includes("20,5005°"), true);
      $("metric").value = "horizontal";
      refresh();
    }
    $("points").value = "1";
    $("points").dispatchEvent(new Event("change"));
    equal($("coordinates").textContent.includes("10163"), true);
    $("city").value = "";
    refresh();
    equal($("values").rows.length, 0);
    equal($("others").hidden, true);
    document.body.prepend(Object.assign(document.createElement("output"), {id:"verification", textContent:"OK"}));
  } catch (error) {
    document.body.prepend(Object.assign(document.createElement("output"), {id:"verification", textContent:error.stack}));
  }
})();
</script>
"""
with TemporaryDirectory(prefix="solisio-edge-") as directory:
    base = Path(directory)
    html = base / "verificacao.html"
    html.write_text((root / "solisio.html").read_text(encoding="utf-8") +
                    '<script type="text/plain" id="fixture">' + horizontal + '</script>' +
                    '<script type="text/plain" id="tilt-fixture">' + tilt + '</script>' +
                    test, encoding="utf-8")
    result = subprocess.run([str(args.edge), "--headless", "--disable-gpu",
                             "--no-first-run", "--window-size=390,844",
                             "--user-data-dir=" + str(base / "perfil"),
                             "--virtual-time-budget=15000", "--dump-dom", html.as_uri()],
                            capture_output=True, timeout=60)
    output = result.stdout.decode("utf-8", errors="replace")
    start = output.find('<output id="verification">')
    assert start >= 0, result.stderr.decode(errors="replace")[-1500:]
    result_text = output[start:output.index("</output>", start)]
    assert result_text.endswith(">OK"), result_text
    print("Edge file:// em janela de 390 px: OK")
