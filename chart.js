"use strict";

// O gráfico e a tabela recebem os mesmos valores em unidades de apresentação.
function renderAtlasChart(svg, {label, unit, source, rows, solar}) {
  svg.replaceChildren();
  function add(tag, attributes, content, parent = svg) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) {
      element.setAttribute(key, value);
    }
    if (content !== undefined) element.textContent = content;
    parent.append(element);
    return element;
  }

  const categories = solar ? rows.filter(row => row.period !== "Anual") : rows;
  const annual = solar ? rows.find(row => row.period === "Anual")?.value : null;
  const values = rows.map(row => row.value).filter(Number.isFinite);
  add("title", {}, label + " (" + unit + ")");
  add("desc", {}, source);
  if (!values.length) {
    add("text", {x: 200, y: 128, "text-anchor": "middle", fill: "#385958",
      "font-size": 14}, "Sem valores publicados para este ponto.");
    return;
  }

  const left = 42, right = 394, top = 34, bottom = 220;
  // Intervalos regulares a partir de zero, incluindo a referência mesmo que
  // a média publicada seja maior que todos os valores mensais disponíveis.
  const targetStep = (Math.max(...values) || 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const multiple = [1, 2, 2.5, 5, 10].find(n => n * magnitude >= targetStep);
  const step = multiple * magnitude;
  const ticks = Math.max(1, Math.ceil(Math.max(...values) / step));
  const y = value => bottom - (bottom - top) * (value / (ticks * step));
  const tickFormat = new Intl.NumberFormat("pt-BR", {maximumSignificantDigits: 4});
  const valueFormat = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 3, maximumFractionDigits: 3
  });
  const axis = {fill: "#385958", "font-size": 13};
  add("text", {...axis, x: left, y: 17}, unit);
  for (let tick = 0; tick <= ticks; tick++) {
    const value = tick * step;
    const level = y(value);
    add("line", {x1: left, x2: right, y1: level, y2: level,
      stroke: tick ? "#d8e6e2" : "#76938d"});
    add("text", {...axis, x: left - 5, y: level + 4,
      "text-anchor": "end"}, tickFormat.format(value));
  }

  const slot = (right - left) / categories.length;
  const width = Math.min(slot * 0.7, 62);
  categories.forEach(({period, value}, i) => {
    const center = left + slot * (i + 0.5);
    add("text", {...axis, x: center, y: bottom + 20, "text-anchor": "middle"}, period);
    if (!Number.isFinite(value)) {
      const gap = add("text", {...axis, x: center, y: bottom - 5, "text-anchor": "middle"}, "—");
      add("title", {}, period + " · Indisponível", gap);
      return;
    }
    const bar = add("rect", {class: "chart-bar", "data-period": period, "data-value": value,
      x: center - width / 2, y: y(value), width, height: bottom - y(value), fill: "#17696a"});
    add("title", {}, period + " · " + valueFormat.format(value) + " " + unit, bar);
    if (value === 0) {
      add("line", {x1: center - width / 2, x2: center + width / 2, y1: bottom, y2: bottom,
        stroke: "#17696a", "stroke-width": 2});
    }
  });

  if (Number.isFinite(annual)) {
    const level = y(annual);
    add("line", {class: "chart-annual", "data-value": annual,
      x1: left, x2: right, y1: level, y2: level, stroke: "#833c00",
      "stroke-width": 2, "stroke-dasharray": "6 4"});
    add("text", {class: "chart-annual-label", x: right, y: level - 5, "text-anchor": "end",
      fill: "#723400", stroke: "white", "stroke-width": 4, "paint-order": "stroke",
      "font-size": 13, "font-weight": 600}, "Média anual · " + valueFormat.format(annual));
  }
}
