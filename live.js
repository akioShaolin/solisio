"use strict";

const cresesbEndpoint = "https://cresesb.cepel.br/index.php";
const liveFailures = new Map();

function cresesbCoordinate(text, hemispheres) {
  const parts = /^\s*(\d+(?:[,.]\d+)?)\s*°\s*([NSLOEW])\s*$/iu.exec(text);
  if (!parts || !hemispheres.includes(parts[2])) return NaN;
  const magnitude = Number(parts[1].replace(",", "."));
  return "SOW".includes(parts[2]) ? -magnitude : magnitude;
}

function readSunData(fragment, point, kind, checkedAt) {
  const text = element => element.textContent.replace(/\s+/g, " ").trim();
  const edition = [...fragment.querySelectorAll("p")].some(paragraph => {
    const description = normalize(text(paragraph));
    return description.includes("2ª edicao do atlas brasileiro de energia solar em 2017") &&
      description.includes("atualizacao da base de dados do sundata");
  });
  const output = fragment.querySelector("#data_output");
  if (!edition || !output) return {series: null, status: "Edição da resposta SunData não confirmada."};
  const summary = output.querySelector("#tb_sundata");
  if (!summary) return {series: null, status: "O SunData não retornou sua tabela de pontos."};

  // O SunData apresenta coordenadas com até três casas e omite zeros finais.
  // A tolerância de meio milésimo de grau é menor que a malha solar de 0,1°.
  const matches = [...summary.querySelectorAll("tbody tr")].filter(row => {
    const cells = row.cells;
    if (cells.length < 8) return false;
    const lat = cresesbCoordinate(text(cells[5]), "NS");
    const lon = cresesbCoordinate(text(cells[6]), "LOEW");
    return Math.abs(lat - point.lat) <= 0.000500001 && Math.abs(lon - point.lon) <= 0.000500001;
  });
  const anchor = matches.length === 1 && matches[0].querySelector("a[href^='#localidade_']");
  const station = anchor && /^#localidade_(\d+)$/.exec(anchor.getAttribute("href"));
  if (!station) return {series: null, status: "O SunData não confirmou as coordenadas do ponto selecionado."};
  // O código do CRESESB liga as tabelas da própria resposta, nunca as duas bases.
  const control = output.querySelector('table.tb_sundata input[name="cb_' + station[1] + '"]');
  const table = control?.closest("table");
  const columns = table?.querySelector("tr.tb_header");
  const publishedPeriods = columns && [...columns.cells].slice(0, 13).map(cell => normalize(text(cell)));
  const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez", "media"];
  if (!table?.tHead || !table.tBodies.length || !/kWh\/m2\.dia/i.test(text(table.tHead)) ||
      publishedPeriods?.join() !== months.join()) {
    return {series: null, status: "Períodos ou unidades do SunData não confirmados."};
  }
  const metric = kind === "tilt" ? "angulo igual a latitude" : "plano horizontal";
  const row = [...table.tBodies[0].rows].find(item =>
    item.cells[1] && normalize(text(item.cells[1])) === metric);
  if (!row || row.cells.length !== 17) return {series: null, status: "Métrica ausente na resposta SunData."};
  const slope = text(row.cells[2]);
  if (!/^\d+(?:[,.]\d+)?\s*°\s*[NSLOEW]$/iu.test(slope)) {
    return {series: null, status: "Inclinação ou orientação do SunData não confirmada."};
  }
  const values = [...row.cells].slice(3, 16).map(cell => {
    const raw = text(cell);
    if (["", "-", "—"].includes(raw)) return null;
    return /^\d+(?:[,.]\d+)?$/.test(raw) ? Number(raw.replace(",", ".")) : NaN;
  });
  if (values.some(Number.isNaN) || !values.some(Number.isFinite)) {
    return {series: null, status: "Valores do SunData ausentes ou em formato desconhecido."};
  }
  const label = "Irradiação · " + (kind === "tilt" ? "Inclinação igual à latitude" : "Plano horizontal");
  return {status: "", series: {solar: true, label, unit: "kWh/m²/dia",
    source: "Consulta ao vivo · CRESESB/SunData · Atlas Solar INPE/LABREN, 2ª edição (2017) · " +
      "ponto SunData " + station[1] + " · " + slope + " · consulta em " + checkedAt.toLocaleString("pt-BR"),
    rows: periods.map((period, i) => ({period, value: values[i]}))}};
}

async function fetchAtlasLive({mode, kind, point, signal}) {
  if (point.lat < -40 || point.lat > 12 || point.lon < -80 || point.lon > -30) {
    return {series: null, status: "Ponto fora da faixa de consulta do CRESESB."};
  }
  const cached = liveFailures.get(mode);
  if (cached && Date.now() < cached.until) return {series: null, status: cached.status};
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, {once: true});
  if (signal?.aborted) cancel();
  const deadline = setTimeout(cancel, 10000);
  try {
    const response = await fetch(cresesbEndpoint, {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal,
      body: new URLSearchParams({
        section: mode === "solar" ? "sundata" : "atlas_eolico", lang: "pt", formato: "1",
        latitude_dec: String(Math.abs(point.lat)), longitude_dec: String(Math.abs(point.lon)),
        hemi_lat: point.lat < 0 ? "0" : "1", latitude: String(point.lat), longitude: String(point.lon)
      })
    });
    if (!response.ok) return {series: null, status: "CRESESB retornou HTTP " + response.status + "."};
    const fragment = document.createElement("template");
    fragment.innerHTML = await response.text();
    if (mode === "solar") return readSunData(fragment.content, point, kind, new Date());
    const windTable = fragment.content.querySelector("#data_output #tb_atlas_eolico");
    const status = windTable
      ? "O CRESESB respondeu com o atlas legado a 50 m. O ponto selecionado pertence à grade anual a 100 m do CEPEL."
      : "A resposta do CRESESB não contém uma tabela eólica verificável.";
    return {series: null, status};
  } catch (error) {
    if (signal?.aborted) throw error;
    const status = error.name === "AbortError" ? "A consulta ao vivo ao CRESESB excedeu 10 segundos."
      : "O navegador não conseguiu ler a consulta ao vivo ao CRESESB.";
    liveFailures.set(mode, {until: Date.now() + 60000, status});
    return {series: null, status};
  } finally {
    clearTimeout(deadline);
    signal?.removeEventListener("abort", cancel);
  }
}
