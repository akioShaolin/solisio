"use strict";

const solar = "https://labren.ccst.inpe.br/atlas_2017.html";
const wind = "https://novoatlas.cepel.br/index.php/mapas-tematicos/";
const metrics = {
  solar: [["horizontal", "Plano horizontal", "kWh/m²/dia"],
    ["tilt", "Inclinação igual à latitude", "kWh/m²/dia"]],
  wind: [["speed", "Velocidade média do vento", "m/s"],
    ["scale", "Fator C de Weibull", "m/s"],
    ["shape", "Fator k de Weibull", "adimensional"],
    ["power", "Densidade de potência", "W/m²"]]
};
const months = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC ANNUAL".split(" ");
const periods = "Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez Anual".split(" ");
const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const radians = value => value * Math.PI / 180;
const degrees = value => value * 180 / Math.PI;

// Vincenty inverso no elipsoide WGS84. A busca só avalia pares próximos.
function distance(lat, lon, pointLat, pointLon) {
  const a = 6378137;
  const f = 1 / 298.257223563;
  const b = a * (1 - f);
  const u1 = Math.atan((1 - f) * Math.tan(radians(lat)));
  const u2 = Math.atan((1 - f) * Math.tan(radians(pointLat)));
  const s1 = Math.sin(u1), c1 = Math.cos(u1), s2 = Math.sin(u2), c2 = Math.cos(u2);
  const l = radians(pointLon - lon);
  let lambda = l;
  for (let iteration = 0; iteration < 100; iteration++) {
    const sl = Math.sin(lambda), cl = Math.cos(lambda);
    const sinSigma = Math.hypot(c2 * sl, c1 * s2 - s1 * c2 * cl);
    if (sinSigma === 0) return 0;
    const cosSigma = s1 * s2 + c1 * c2 * cl;
    const sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = c1 * c2 * sl / sinSigma;
    const cosSqAlpha = 1 - sinAlpha ** 2;
    const cos2SigmaM = cosSqAlpha > 0 ? cosSigma - 2 * s1 * s2 / cosSqAlpha : 0;
    const c = f / 16 * cosSqAlpha * (4 + f * (4 - 3 * cosSqAlpha));
    const next = l + (1 - c) * f * sinAlpha * (sigma + c * sinSigma *
      (cos2SigmaM + c * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
    if (Math.abs(next - lambda) < 1e-14) {
      const uSq = cosSqAlpha * (a ** 2 - b ** 2) / b ** 2;
      const A = 1 + uSq / 16384 * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
      const B = uSq / 1024 * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
      const delta = B * sinSigma * (cos2SigmaM + B / 4 *
        (cosSigma * (-1 + 2 * cos2SigmaM ** 2) - B / 6 * cos2SigmaM *
        (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)));
      return b * A * (sigma - delta);
    }
    lambda = next;
  }
  throw new Error("Distância geodésica sem convergência.");
}

const nearby = (index, lat, lon) => {
  const candidates = [];
  // Limite conservador para a latitude em todo o WGS84.
  const padding = degrees(15000 / 6335000);
  for (let cell = Math.floor((lat - padding) * 10); cell <= Math.floor((lat + padding) * 10); cell++) {
    for (const point of index.get(cell) || []) {
      const metres = distance(lat, lon, point.lat, point.lon);
      if (metres <= 15000) candidates.push({ point, metres });
    }
  }
  return candidates.sort((a, b) => a.metres - b.metres ||
    (a.point.id < b.point.id ? -1 : Number(a.point.id > b.point.id)));
};

function readSolar(text, kind) {
  const lines = text.trim().split(/\r?\n/);
  const header = lines.shift().split(";");
  const fields = ["ID", "COUNTRY", "LON", "LAT", ...months];
  if (fields.some(field => !header.includes(field))) {
    throw new Error("Cabeçalho incompatível com o CSV nacional do Atlas Solar.");
  }

  const index = new Map(), ids = new Set();
  const get = field => header.indexOf(field);
  const monthColumns = months.map(get);
  const idCol = get("ID"), latCol = get("LAT"), lonCol = get("LON");
  for (const line of lines) {
    const row = line.split(";");
    if (row.length !== header.length) throw new Error("Linha inválida no CSV.");
    const id = row[idCol];
    const lat = Number(row[latCol]), lon = Number(row[lonCol]);
    if (!/^\d+$/.test(id) || !row[latCol] || !row[lonCol] ||
        !Number.isFinite(lat) || lat < -35 || lat > 7 ||
        !Number.isFinite(lon) || lon < -75 || lon > -28 || ids.has(id)) {
      throw new Error("Identificador ou coordenada inválida no CSV.");
    }
    const values = monthColumns.map(column => {
      const raw = row[column].trim();
      if (!raw || normalize(raw) === "nan" || raw === "-9999") return null;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) throw new Error("Irradiação inválida no CSV.");
      return value / 1000;
    });
    ids.add(id);
    const cell = Math.floor(lat * 10);
    if (!index.has(cell)) index.set(cell, []);
    index.get(cell).push({ id, lat, lon, values });
  }
  if (ids.size !== 72272) throw new Error("Cobertura incompleta. Importe o CSV nacional com 72.272 pontos.");
  return { index, kind };
}

const $ = id => document.getElementById(id);
const selection = { datasets: new Map(), matches: [], revision: 0, message: "" };
const municipalities = JSON.parse($("municipalities").textContent);
const collator = new Intl.Collator("pt-BR");
const stateNames = {
  AC:"Acre", AL:"Alagoas", AP:"Amapá", AM:"Amazonas", BA:"Bahia", CE:"Ceará",
  DF:"Distrito Federal", ES:"Espírito Santo", GO:"Goiás", MA:"Maranhão",
  MT:"Mato Grosso", MS:"Mato Grosso do Sul", MG:"Minas Gerais", PA:"Pará",
  PB:"Paraíba", PR:"Paraná", PE:"Pernambuco", PI:"Piauí", RJ:"Rio de Janeiro",
  RN:"Rio Grande do Norte", RS:"Rio Grande do Sul", RO:"Rondônia", RR:"Roraima",
  SC:"Santa Catarina", SP:"São Paulo", SE:"Sergipe", TO:"Tocantins"
};
const seats = new Map(municipalities.map(city => [city[0], city]));
const fmt = (value, digits) => value.toLocaleString("pt-BR", {
  minimumFractionDigits: digits, maximumFractionDigits: digits
});
const activeMetric = () => metrics[$("mode").value].find(metric => metric[0] === $("metric").value);
const option = (label, value) => new Option(label, value);
const coords = ({lat, lon}) => fmt(lat, 4) + "°, " + fmt(lon, 4) + "°";

function fillStates() {
  const query = normalize($("ufQuery").value.trim());
  const previous = $("uf").value;
  $("uf").replaceChildren(option("Selecione", ""), ...Object.entries(stateNames)
    .filter(([uf, name]) => normalize(uf + " " + name).includes(query))
    .sort((a, b) => collator.compare(a[1], b[1]))
    .map(([uf, name]) => option(uf + " · " + name, uf)));
  if ([...$("uf").options].some(item => item.value === previous)) $("uf").value = previous;
  fillCities();
}

function fillCities() {
  const query = normalize($("cityQuery").value.trim());
  const previous = $("city").value;
  const uf = $("uf").value;
  $("city").replaceChildren(option("Selecione", ""), ...municipalities
    .filter(([code, state, name]) => state === uf && normalize(name + " " + code).includes(query))
    .sort((a, b) => collator.compare(a[2], b[2]))
    .map(([code, , name]) => option(name + " · " + code, code)));
  if ([...$("city").options].some(item => item.value === previous)) $("city").value = previous;
  $("city").disabled = !uf;
  $("cityQuery").disabled = !uf;
  refresh();
}

function fillMetrics() {
  const mode = $("mode").value;
  $("metric").replaceChildren(...metrics[mode].map(([id, label]) => option(label, id)));
  $("atlas").href = mode === "solar" ? solar : wind;
  refresh();
}

function refresh() {
  selection.revision++;
  selection.message = "";
  selection.matches = [];
  $("others").hidden = true;
  $("others").open = false;
  $("points").replaceChildren();
  const seat = seats.get($("city").value);
  const [kind] = activeMetric();
  $("file").value = "";
  $("importLabel").hidden = kind !== "horizontal";
  const dataset = selection.datasets.get(kind);
  if (!seat) selection.message = "Selecione a UF e o município.";
  else if (dataset) {
    selection.matches = nearby(dataset.index, seat[3], seat[4]);
    if (!selection.matches.length) selection.message = "Nenhum ponto do atlas até 15 km da sede.";
  } else {
    selection.message = kind === "horizontal"
      ? "Importe o CSV nacional de irradiação global horizontal do INPE."
      : "Dados desta métrica indisponíveis nesta versão.";
  }
  if (selection.matches.length > 1) {
    $("points").replaceChildren(...selection.matches.map(({point, metres}, index) =>
      option((index === 0 ? "Mais próximo · " : "") + fmt(metres / 1000, 2) +
        " km · " + coords(point), index)));
    $("others").hidden = false;
  }
  showPoint(0);
}

function showPoint(index) {
  const match = selection.matches[index];
  $("result").hidden = !match;
  $("values").replaceChildren();
  $("location").textContent = "";
  $("coordinates").textContent = "";
  $("source").textContent = "";
  $("status").textContent = selection.message;
  if (!match) return;
  const {point, metres} = match;
  const [, uf, name] = seats.get($("city").value);
  $("location").textContent = name + " — " + uf;
  $("coordinates").textContent = "Ponto " + point.id + " · " + coords(point) +
    " · " + fmt(metres / 1000, 3) + " km da sede";
  $("source").textContent = "Atlas Brasileiro de Energia Solar · INPE/LABREN · 2017 · CSV local";
  $("units").textContent = activeMetric()[2];
  point.values.forEach((value, period) => {
    const row = $("values").insertRow();
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = periods[period];
    row.append(label);
    row.insertCell().textContent = value === null ? "Indisponível" : fmt(value, 3);
  });
}

$("file").addEventListener("change", async () => {
  const file = $("file").files[0];
  if (!file) return;
  const revision = ++selection.revision;
  const [kind] = activeMetric();
  try {
    if (file.name.toLowerCase() !== "global_horizontal_means.csv") {
      throw new Error("Selecione global_horizontal_means.csv, extraído do ZIP oficial.");
    }
    $("status").textContent = "Lendo a grade do atlas…";
    const csv = await file.text();
    if (revision !== selection.revision) return;
    selection.datasets.set(kind, readSolar(csv, kind));
    refresh();
  } catch (error) {
    if (revision === selection.revision) $("status").textContent = error.message;
  }
});

$("github").href = "https://github.com/akioShaolin/solisio";
$("galeria").href = "https://www.galeria-2048.com.br/";
$("ufQuery").addEventListener("input", fillStates);
$("cityQuery").addEventListener("input", fillCities);
$("uf").addEventListener("change", () => { $("cityQuery").value = ""; fillCities(); });
$("city").addEventListener("change", refresh);
$("metric").addEventListener("change", refresh);
$("mode").addEventListener("change", fillMetrics);
$("points").addEventListener("change", () => showPoint(Number($("points").value)));
fillMetrics();
fillStates();
