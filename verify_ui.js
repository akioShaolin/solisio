async function verifyInterface(reference) {
  const report = {};
  const cityIds = ["10341", "10163", "10340", "10162", "10342", "10164"];
  const ids = () => selection.matches.map(match => String(match.point.id));
  const visible = () => !$("result").hidden && $("values").rows.length > 0;
  const firstValue = () => $("values").rows[0]?.cells[1].textContent;
  const text = id => $(id)?.textContent || "";
  const assert = (ok, detail) => { if (!ok) throw new Error(detail); };
  function equal(actual, expected) {
    assert(JSON.stringify(actual) === JSON.stringify(expected),
      JSON.stringify({actual, expected}));
  }
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function waitFor(test, detail) {
    const start = performance.now();
    while (!test()) {
      if (performance.now() - start > 25000) {
        throw Error(detail + " | " + text("status") + " | " + text("liveStatus") + " | " + text("coordinates"));
      }
      await delay(25);
    }
  }
  function change(id, value, event = "change") {
    $(id).value = value;
    $(id).dispatchEvent(new Event(event, {bubbles: true}));
  }
  function enter(lat, lon) {
    change("latitude", lat, "input");
    change("longitude", lon, "input");
  }
  function solarChart() {
    const bars = [...$("chart").querySelectorAll(".chart-bar")];
    equal(bars.length, 12);
    bars.forEach((bar, i) => {
      equal(bar.dataset.period, $("values").rows[i].cells[0].textContent);
      equal(fmt(Number(bar.dataset.value), 3), $("values").rows[i].cells[1].textContent);
    });
    const annual = $("chart").querySelector(".chart-annual");
    equal(annual.getAttribute("y1"), annual.getAttribute("y2"));
    equal(fmt(Number(annual.dataset.value), 3), $("values").rows[12].cells[1].textContent);
  }
  function steadyLive() {
    const status = text("liveStatus");
    return text("source").startsWith("Consulta ao vivo ·") ||
      (status && !/consultando|tentando|aguardando|em andamento|verificando|carregando/i.test(status));
  }
  function checkEmpty() {
    equal($("result").hidden, true);
    equal($("values").rows.length, 0);
    equal($("chart").childElementCount, 0);
    equal($("others").hidden, true);
  }
  function exhaustive(lat, lon) {
    // Usa todos os centroides do arquivo histórico original como referência independente do índice.
    return reference.map(([id, pointLat, pointLon]) => [id, distance(lat, lon, pointLat, pointLon)])
      .filter(([, metres]) => metres <= 15000)
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([id]) => id);
  }

  equal($("searchBy").value, "city");
  equal(document.querySelectorAll("#cityFields select").length, 2);
  equal(document.querySelectorAll("#cityFields input, #ufQuery, #cityQuery, #official, #officialButton").length, 0);
  equal(seats.get("350550").slice(1), ["SP", "Barretos", -20.55, -48.56]);
  equal(normalize("São João"), "sao joao");
  assert(new Set(municipalities.filter(city => city[2] === "Bom Jesus").map(city => city[1])).size > 1,
    "Municípios homônimos foram perdidos");
  change("uf", "SP");
  equal($("city").value, "");
  change("city", "350550");
  for (const [mode, statusKey, sourceKey] of [
    ["solar", "solar", "fonteSolar"], ["wind", "eolico", "fonteEolica"]
  ]) {
    change("mode", mode);
    await waitFor(() => visible() && steadyLive(), "Estado final da leitura CRESESB " + mode);
    report[statusKey] = text("liveStatus") || "Consulta ao vivo";
    report[sourceKey] = text("source");
  }

  // Isola as referências do CSV nacional da precisão e da disponibilidade do serviço ao vivo.
  const realFetch = window.fetch;
  let responseBody;
  liveFailures.clear();
  window.fetch = (url, options) => {
    if (url !== cresesbEndpoint) return realFetch.call(window, url, options);
    return Promise.resolve(new Response(responseBody, {status: responseBody ? 200 : 503}));
  };
  try {
    return await verifyFixtures();
  } finally {
    window.fetch = realFetch;
    liveFailures.clear();
  }

  async function verifyFixtures() {
    change("mode", "solar");
    await waitFor(visible, "Primeira consulta solar");
    equal(ids(), cityIds);
    equal(ids(), exhaustive(-20.55, -48.56));
    equal(Math.round(selection.matches[0].metres * 100), 559899);
    equal($("others").open, false);
    equal(firstValue(), "5,807");
    equal($("values").rows[12].cells[1].textContent, "5,194");
    solarChart();
    const chartBox = $("chart").getBoundingClientRect();
    const tableBox = $("resultTable").getBoundingClientRect();
    assert(innerWidth > 768 ? chartBox.right <= tableBox.left : chartBox.bottom <= tableBox.top,
      "Disposição do gráfico e da tabela");
    assert(document.documentElement.scrollWidth <= innerWidth, "Rolagem horizontal");
    change("metric", "tilt");
    await waitFor(() => visible() && firstValue() === "5,245", "Grade inclinada");
    equal($("values").rows[12].cells[1].textContent, "5,423");
    assert(text("source").includes("20,5005°"), "Inclinação publicada");
    solarChart();
    change("metric", "horizontal");
    await waitFor(() => visible() && firstValue() === "5,807", "Retorno à horizontal");
    change("points", "1");
    await waitFor(() => text("coordinates").includes("10163") && firstValue() === "5,823", "Ponto alternativo");
    solarChart();
    $("copyTable").click();
    await waitFor(() => text("copyFeedback") === "Tabela copiada", "Cópia nativa");
    const copied = await navigator.clipboard.readText();
    const lines = copied.split(/\r?\n/);
    equal(lines.length, 14);
    equal(lines.every(line => line.split("\t").length === 2), true);
    equal(lines[0], "Período\tIrradiação (kWh/m²/dia)");
    equal(lines[1], "Jan\t5,823");
    equal(lines[13], "Anual\t5,175");
    report.copied = copied;
    Object.defineProperty(navigator, "clipboard", {configurable: true,
      value: {writeText: async () => { throw Error("Permissão negada"); }}});
    $("copyTable").click();
    await waitFor(() => !$("manualCopy").hidden, "Cópia manual");
    equal($("copyText").value.split("\n"), lines);
    equal(document.activeElement === $("copyText"), true);
    equal($("copyText").selectionStart, 0);
    equal($("copyText").selectionEnd, $("copyText").value.length);

    change("uf", "RR");
    equal($("city").value, "");
    checkEmpty();
    equal($("manualCopy").hidden, true);
    assert([...$("city").options].every(option => !option.value || seats.get(option.value)[1] === "RR"),
      "A lista de municípios inclui outra UF");
    change("city", "140010");
    await waitFor(() => visible() && text("location").includes("Boa Vista"), "Sede norte");
    const north = seats.get("140010");
    equal(ids(), exhaustive(north[3], north[4]));
    report.norte = ids()[0];
    change("uf", "SP");
    change("city", "350550");
    change("mode", "wind");
    await waitFor(() => visible() && $("values").rows.length === 1 && firstValue() === "5,249", "Vento por município");
    equal(ids().length, 29);
    equal(ids()[0], "64885");
    for (const [metric, value, unit] of [["speed","5,249","m/s"],["scale","5,926","m/s"],
        ["shape","2,096","adimensional"],["power",null,"W/m²"]]) {
      change("metric", metric);
      await waitFor(() => visible() && text("units").includes(unit), "Métrica eólica " + metric);
      equal($("values").rows[0].cells[0].textContent, "Anual (2013)");
      if (value === null) {
        equal($("values").rows[0].cells[1].dataset.missing, "true");
        equal(tableToTsv($("resultTable")).split("\r\n")[1], "Anual (2013)\t");
        equal($("chart").querySelectorAll(".chart-bar").length, 0);
      } else {
        equal(firstValue(), value);
        equal($("chart").querySelectorAll(".chart-bar").length, 1);
      }
    }
    change("searchBy", "coordinates");
    enter("-20,55", "-48,56");
    change("metric", "speed");
    await waitFor(() => visible() && firstValue() === "5,249", "Vento por coordenadas");
    change("points", "1");
    await waitFor(() => visible() && text("coordinates").includes(ids()[1]), "Ponto eólico alternativo");
    equal(fmt(Number($("chart").querySelector(".chart-bar").dataset.value), 3), firstValue());
    change("mode", "solar");
    await waitFor(() => visible() && ids()[0] === "10341", "Solar por coordenadas");
    equal(ids(), cityIds);
    change("coordFormat", "dms");
    enter('20°33\'00"S', "48°33′36″ O");
    await waitFor(() => visible() && ids()[0] === "10341", "Barretos em GMS");
    equal(ids(), cityIds);
    enter("20°30′01,8″ S", "48°26′56,4″ O");
    await waitFor(() => visible() && ids()[0] === "10342", "Centro manual em GMS");
    equal(selection.matches[0].metres, 0);
    change("coordFormat", "decimal");
    enter("-20.5005", "-48.4490");
    await waitFor(() => visible() && ids()[0] === "10342", "Centro manual decimal");
    equal(selection.matches[0].metres, 0);
    change("metric", "tilt");
    await waitFor(() => visible() && text("source").includes("20,5005°"), "Centro manual inclinado");
    equal(ids()[0], "10342");
    change("latitude", "91", "input");
    equal($("latitude").getAttribute("aria-invalid"), "true");
    assert(text("latitudeError").trim(), "Latitude inválida sem explicação");
    checkEmpty();
    enter("0", "130");
    await waitFor(() => /nenhum ponto/i.test(text("status")), "Raio vazio confirmado");
    equal(ids(), []);
    checkEmpty();
    change("coordFormat", "dms");
    enter("0°30′00″ S", "48°00′00″ L");
    change("coordFormat", "decimal");
    equal(Number($("latitude").value.replace(",", ".")), -0.5);
    equal(Number($("longitude").value.replace(",", ".")), 48);
    change("coordFormat", "dms");
    change("longitude", "48°00′00″ E", "input");
    change("coordFormat", "decimal");
    equal(Number($("longitude").value.replace(",", ".")), 48);
    change("coordFormat", "dms");
    for (const [field, bad] of [["latitude","90°00′01″ N"],["longitude","180°01′00″ E"],
      ["latitude","12°60′00″ N"],["latitude","12°00′60″ N"],["longitude","12°00′−1″ E"],
      ["latitude","-20°33′00″ N"],["longitude","+48°33′36″ O"],["latitude","12°00′00″ E"]]) {
      enter("20°33′00″ S", "48°33′36″ O");
      change(field, bad, "input");
      equal($(field).getAttribute("aria-invalid"), "true");
      assert(text(field + "Error").trim(), "GMS inválido sem explicação");
      checkEmpty();
    }
    // Cobertura espacial no limite, vazia e desempate com um índice sintético.
    const rim = delta => ({lat: 0, lon: degrees((15000 + delta) / 6378137), id: String(delta)});
    const boundary = new Map([[0, [rim(-0.01), rim(0), rim(0.01)]]]);
    equal(nearby(boundary, 0, 0).map(x => x.point.id), ["-0.01","0"]);
    const twins = new Map([[0, [{id:"b",lat:0,lon:0},{id:"a",lat:0,lon:0}]]]);
    equal(nearby(twins, 0, 0).map(x => x.point.id), ["a","b"]);

    // Os erros injetados abaixo são simulações, independentes dos testes do provedor acima.
    const load = loadSnapshot;
    try {
      let lookups = 0;
      loadSnapshot = async () => { lookups++; throw new Error("falha de leitura simulada"); };
      change("latitude", "91°00′00″ N", "input");
      equal(lookups, 0);
      change("coordFormat", "decimal");
      enter("-20.55", "-48.56");
      await waitFor(() => /cobertura indisponível/i.test(text("status")), "Falha de cobertura");
      assert(lookups > 0, "A simulação de falha não foi usada");
      checkEmpty();
    } finally {
      loadSnapshot = load;
    }

    const live = fetchAtlasLive;
    try {
      let finishFirst;
      let requests = 0;
      fetchAtlasLive = () => {
        if (++requests === 1) return new Promise(resolve => { finishFirst = resolve; });
        return Promise.resolve({series: null, status: "Resposta de teste da nova seleção"});
      };
      change("searchBy", "city");
      await waitFor(() => typeof finishFirst === "function", "Consulta simulada em andamento");
      change("uf", "RR");
      change("city", "140010");
      await waitFor(() => visible() && text("location").includes("Boa Vista"), "Troca de município");
      finishFirst({series: null, status: "Resposta obsoleta"});
      await waitFor(() => requests >= 2 && text("liveStatus").includes("nova seleção"),
        "Resposta da seleção ativa");
      equal(ids(), exhaustive(north[3], north[4]));
      assert(!text("liveStatus").includes("obsoleta"), "Chegou uma resposta obsoleta");
    } finally {
      fetchAtlasLive = live;
    }
    // Resposta representativa do SunData, com o ID próprio e as duas casas decimais publicadas.
    const months = "Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez Média".split(" ");
    const values = "5,81 6,10 5,23 4,90 4,25 3,98 4,24 5,13 5,12 5,61 5,79 6,16 5,19".split(" ");
    const cells = (tag, items) => items.map(item => "<" + tag + ">" + item + "</" + tag + ">").join("");
    responseBody = `<p>2ª edição do Atlas Brasileiro de Energia Solar em 2017.
      Atualização da base de dados do SunData.</p><section id="data_output">
      <table id="tb_sundata"><tbody><tr><td></td><td><a href="#localidade_10340">Barretos</a></td>
      <td>Barretos</td><td>SP</td><td>Brasil</td><td>20,5° S</td><td>48,549° O</td><td>5,7</td>
      </tr></tbody></table><table class="tb_sundata"><thead><tr><th>kWh/m<sup>2</sup>.dia</th></tr>
      <tr class="tb_header">${cells("th", months)}</tr></thead><tbody><tr><td><input name="cb_10340"></td>
      <td>Plano Horizontal</td><td>0° N</td>${cells("td", values)}<td>2,18</td></tr></tbody></table></section>`;
    change("uf", "SP");
    change("metric", "horizontal");
    change("city", "350550");
    await waitFor(() => visible() && steadyLive(), "Resposta simulada do SunData");
    assert(text("source").startsWith("Consulta ao vivo · CRESESB/SunData"), text("liveStatus"));
    equal($("atlas").href, cresesbEndpoint + "?section=sundata");
    assert(text("coordinates").includes("Ponto 10341"), "ID do atlas selecionado");
    assert(text("source").includes("ponto SunData 10340"), "ID da estação confirmada");
    equal([...$("values").rows].map(row => row.cells[1].textContent), values.map(value => value + "0"));
    solarChart();
    report.simulacaoSolar = "Resposta SunData verificada no gráfico, na tabela e no crédito.";
    return report;
  }
}
