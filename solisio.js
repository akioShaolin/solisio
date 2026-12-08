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
const windMetrics = ["speed", "scale", "shape", "power"];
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
  // Em uma geodésica de até 15 km, a latitude também fica dentro dessa faixa
  // ao longo do trajeto. Use o menor raio de paralelo possível na faixa.
  const maxLatitude = Math.min(90, Math.abs(lat) + padding);
  const longitudePadding = Math.min(180, padding / Math.cos(radians(maxLatitude)));
  for (let cell = Math.floor((lat - padding) * 10); cell <= Math.floor((lat + padding) * 10); cell++) {
    for (const point of index.get(cell) || []) {
      const delta = Math.abs(point.lon - lon);
      if (Math.min(delta, 360 - delta) > longitudePadding) continue;
      const metres = distance(lat, lon, point.lat, point.lon);
      if (metres <= 15000) candidates.push({ point, metres });
    }
  }
  return candidates.sort((a, b) => a.metres - b.metres ||
    (a.point.id < b.point.id ? -1 : Number(a.point.id > b.point.id)));
};

const $ = id => document.getElementById(id);
const selection = { matches: [], revision: 0, source: "", live: null, timer: null };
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
const manual = { lat: null, lon: null };
const coordinateFields = { lat: "latitude", lon: "longitude" };

function checkCoordinate(axis, showRequired = false) {
  const field = $(coordinateFields[axis]);
  const format = $("coordFormat").value;
  let message = "";
  manual[axis] = null;
  if (field.value.trim() || showRequired) {
    try {
      manual[axis] = parseCoordinate(field.value, axis, format);
    } catch (error) {
      message = error.message;
    }
  }
  $(field.id + "Error").textContent = message;
  field.setAttribute("aria-invalid", String(Boolean(message)));
  field.setCustomValidity(message);
}

function updateFormat() {
  const format = $("coordFormat").value;
  const cacoal = seats.get("110004");
  $("latitude").placeholder = formatCoordinate(cacoal[3], "lat", format);
  $("longitude").placeholder = formatCoordinate(cacoal[4], "lon", format);
  for (const [axis, id] of Object.entries(coordinateFields)) {
    if (manual[axis] === null) {
      checkCoordinate(axis);
    } else {
      // Trocar a representação mantém o valor canônico usado na busca.
      $(id).value = formatCoordinate(manual[axis], axis, format);
    }
  }
  refresh();
}

function searchCenter() {
  if ($("searchBy").value === "coordinates") {
    const {lat, lon} = manual;
    if (lat === null || lon === null) return null;
    const latitude = formatCoordinate(lat, "lat", "decimal");
    const longitude = formatCoordinate(lon, "lon", "decimal");
    return {lat, lon, name: latitude + "°, " + longitude + "°", reference: "das coordenadas informadas"};
  }
  const seat = seats.get($("city").value);
  if (!seat) return null;
  const [, uf, name, lat, lon] = seat;
  return {lat, lon, name: name + " — " + uf, reference: "da sede"};
}

function fillStates() {
  $("uf").replaceChildren(option("Selecione", ""), ...Object.entries(stateNames)
    .sort((a, b) => collator.compare(a[1], b[1]))
    .map(([uf, name]) => option(uf + " · " + name, uf)));
  fillCities();
}

function fillCities() {
  const uf = $("uf").value;
  $("city").replaceChildren(option("Selecione", ""), ...municipalities
    .filter(city => city[1] === uf)
    .sort((a, b) => collator.compare(a[2], b[2]))
    .map(([code, , name]) => option(name + " · " + code, code)));
  $("city").value = "";
  $("city").disabled = !uf;
  refresh();
}

// A digitação no próprio seletor localiza nomes com ou sem acentos.
function enableTypeahead(select) {
  let prefix = "", lastKey = 0;
  select.addEventListener("blur", () => { prefix = ""; });
  select.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.key.length !== 1) return;
    const now = performance.now();
    if (now - lastKey > 900) prefix = "";
    if (event.key === " " && !prefix) return;
    const key = normalize(event.key);
    const find = query => [...select.options].find(item => item.value &&
      item.text.split(" · ").some(field => normalize(field).startsWith(query)));
    let match = find(prefix + key);
    prefix += key;
    if (!match) {
      prefix = key;
      match = find(prefix);
    }
    lastKey = now;
    if (!match) return;
    event.preventDefault();
    if (select.value !== match.value) {
      select.value = match.value;
      select.dispatchEvent(new Event("change", {bubbles: true}));
    }
  });
}

function fillMetrics() {
  const mode = $("mode").value;
  $("metric").replaceChildren(...metrics[mode].map(([id, label]) => option(label, id)));
  refresh();
}

function stopLive() {
  clearTimeout(selection.timer);
  selection.live?.abort();
  selection.live = null;
}

function clearResult() {
  stopLive();
  resetTableCopy();
  $("result").hidden = true;
  $("values").replaceChildren();
  $("chart").replaceChildren();
  for (const id of ["location", "coordinates", "source", "chartLabel", "units", "status", "liveStatus"]) {
    $(id).textContent = "";
  }
}

async function refresh() {
  const revision = ++selection.revision;
  selection.matches = [];
  $("others").hidden = true;
  $("others").open = false;
  $("points").replaceChildren();
  clearResult();
  const center = searchCenter();
  if (!center) {
    $("status").textContent = $("searchBy").value === "coordinates"
      ? "Informe uma latitude e uma longitude válidas." : "Selecione a UF e o município.";
    return;
  }
  const [kind] = activeMetric();
  $("status").textContent = "Consultando a base incorporada…";
  try {
    const dataset = await loadSnapshot(kind, center.lat);
    if (revision !== selection.revision) return;
    selection.source = dataset.source;
    selection.matches = nearby(dataset.index, center.lat, center.lon);
  } catch (error) {
    if (revision === selection.revision) {
      $("status").textContent = "Cobertura indisponível. Não foi possível ler a base incorporada. " + error.message;
    }
    return;
  }
  if (!selection.matches.length) {
    $("status").textContent = "Nenhum ponto do atlas até 15 km " + center.reference + ".";
    return;
  }
  if (selection.matches.length > 1) {
    $("points").replaceChildren(...selection.matches.map(({point, metres}, index) =>
      option((index === 0 ? "Mais próximo · " : "") + fmt(metres / 1000, 2) +
        " km · " + coords(point), index)));
    $("others").hidden = false;
  }
  showPoint(0);
}

function seriesForPoint(point) {
  const [kind, metric, unit] = activeMetric();
  const solar = $("mode").value === "solar";
  const label = solar ? "Irradiação · " + metric : metric;
  let source = selection.source;
  if (kind === "tilt") {
    source += " · Inclinação de " + fmt(Math.abs(point.lat), 4) + "° voltada para o equador";
  }
  const rows = solar
    ? periods.map((period, i) => ({period, value: point.values[i]}))
    : [{period: "Anual (2013)", value: point.values[windMetrics.indexOf(kind)]}];
  return {label, unit, source, rows, solar};
}

function showPoint(index) {
  clearResult();
  const match = selection.matches[index];
  if (!match) return;
  const {point, metres} = match;
  const center = searchCenter();
  const mode = $("mode").value;
  const [kind] = activeMetric();
  $("result").hidden = false;
  $("location").textContent = center.name;
  $("coordinates").textContent = "Ponto " + point.id + " · " + coords(point) +
    " · " + fmt(metres / 1000, 3) + " km " + center.reference;
  $("atlas").href = mode === "solar" ? solar : wind;
  displaySeries(seriesForPoint(point));

  const controller = new AbortController();
  selection.live = controller;
  $("liveStatus").textContent = "Verificando a consulta ao vivo do CRESESB…";
  selection.timer = setTimeout(async () => {
    try {
      const response = await fetchAtlasLive({mode, kind, point, signal: controller.signal});
      if (controller.signal.aborted) return;
      if (response.series) {
        $("atlas").href = "https://cresesb.cepel.br/index.php?section=" +
          (mode === "solar" ? "sundata" : "atlas_eolico");
        displaySeries(response.series);
      }
      $("liveStatus").textContent = response.status;
    } catch {
      if (!controller.signal.aborted) {
        $("liveStatus").textContent = "Consulta ao vivo indisponível. Exibindo a base incorporada.";
      }
    }
  }, 220);
}

function displaySeries(series) {
  resetTableCopy();
  $("values").replaceChildren();
  $("source").textContent = series.source;
  $("chartLabel").textContent = series.label;
  $("units").textContent = (series.solar ? "Irradiação" : series.label) + " (" + series.unit + ")";
  $("status").textContent = series.rows.every(row => row.value === null)
    ? "Esta métrica está indisponível para o ponto na fonte selecionada." : "";
  renderAtlasChart($("chart"), series);
  series.rows.forEach(({period, value}) => {
    const row = $("values").insertRow();
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = period;
    row.append(label);
    const cell = row.insertCell();
    if (value === null) cell.dataset.missing = "true";
    cell.textContent = value === null ? "Indisponível" : fmt(value, 3);
  });
}

$("searchBy").addEventListener("change", () => {
  const byCoordinates = $("searchBy").value === "coordinates";
  $("cityFields").hidden = byCoordinates;
  $("coordFields").hidden = !byCoordinates;
  $("formatLabel").hidden = !byCoordinates;
  refresh();
});
$("coordFormat").addEventListener("change", updateFormat);
for (const [axis, id] of Object.entries(coordinateFields)) {
  $(id).addEventListener("input", () => {
    checkCoordinate(axis);
    refresh();
  });
  $(id).addEventListener("blur", () => {
    if (manual[axis] === null) checkCoordinate(axis, true);
  });
}
enableTypeahead($("uf"));
enableTypeahead($("city"));
$("uf").addEventListener("change", fillCities);
$("city").addEventListener("change", refresh);
$("metric").addEventListener("change", refresh);
$("mode").addEventListener("change", fillMetrics);
$("points").addEventListener("change", () => showPoint(Number($("points").value)));
setupTableCopy();
fillMetrics();
fillStates();
