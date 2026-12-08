"use strict";

let snapshotCatalog;
const snapshotBands = new Map();

function snapshotDataset(kind) {
  const name = ({horizontal: "horizontal", tilt: "tilt", wind: "wind", speed: "wind",
    scale: "wind", shape: "wind", power: "wind"})[kind];
  if (!snapshotCatalog) {
    const catalog = JSON.parse(document.getElementById("snapshots").textContent);
    if (catalog.version !== 1 || !catalog.prepared) throw Error("Versão da base local indisponível.");
    for (const [id, expected] of [["horizontal", 72272], ["tilt", 72272], ["wind", 400194]]) {
      const dataset = catalog.datasets[id];
      const entries = Object.entries(dataset.counts);
      const total = entries.reduce((sum, [, count]) => sum + count, 0);
      if (dataset.total !== expected || total !== expected ||
          entries.some(([band, count]) => !Number.isInteger(count) || count < 1 || !dataset.chunks[band])) {
        throw Error("Cobertura da base local incompleta.");
      }
    }
    snapshotCatalog = catalog;
  }
  if (!name) throw Error("Métrica sem base local.");
  return {name, dataset: snapshotCatalog.datasets[name]};
}

function snapshotInfo(kind) {
  const {dataset} = snapshotDataset(kind);
  const {edition, fileModified, sha256, url, total} = dataset;
  const prepared = snapshotCatalog.prepared;
  const dateLabel = date => date.split("-").reverse().join("/");
  const source = edition + " · Base oficial incorporada · Arquivo atualizado em " +
    dateLabel(fileModified) + " · Cópia preparada em " + dateLabel(prepared);
  return {source, edition, fileModified, prepared, sha256, url, total};
}

async function unpackSnapshotBand(encoded, count, solar) {
  if (typeof DecompressionStream !== "function") {
    throw Error("O navegador precisa de suporte à descompactação gzip para ler o atlas local.");
  }
  const zipped = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
  const stream = new Blob([zipped]).stream().pipeThrough(new DecompressionStream("gzip"));
  const shuffled = new Uint8Array(await new Response(stream).arrayBuffer());
  const stride = solar ? 46 : 44;
  if (shuffled.length !== count * stride) throw Error("Faixa do atlas local incompleta.");
  const buffer = new Uint8Array(shuffled.length);
  for (let column = 0; column < stride; column++) {
    for (let row = 0; row < count; row++) {
      buffer[row * stride + column] = shuffled[column * count + row];
    }
  }
  const view = new DataView(buffer.buffer);
  const points = [];
  for (let offset = 0; offset < buffer.length; offset += stride) {
    const values = [];
    if (solar) {
      for (let pos = 20; pos < stride; pos += 2) {
        const wh = view.getUint16(offset + pos, true);
        values.push(wh === 65535 ? null : wh / 1000);
      }
    } else {
      for (let pos = 20; pos < stride; pos += 8) {
        const value = view.getFloat64(offset + pos, true);
        values.push(Number.isNaN(value) ? null : value);
      }
      values.push(null); // Não há coluna de densidade de potência no CSV nacional.
    }
    points.push({id: String(view.getUint32(offset, true)), lat: view.getFloat64(offset + 4, true),
      lon: view.getFloat64(offset + 12, true), values});
  }
  return points;
}

async function loadSnapshot(kind, latitude) {
  const {name, dataset} = snapshotDataset(kind);
  const index = new Map();
  // Em 15 km a variação de latitude é inferior a 0,14° em todo o WGS84.
  const center = Math.floor(latitude * 10);
  const jobs = [];
  for (let band = center - 2; band <= center + 2; band++) {
    if (!Object.hasOwn(dataset.counts, band)) continue;
    const key = name + "/" + band;
    let pending = snapshotBands.get(key);
    if (!pending) {
      pending = unpackSnapshotBand(dataset.chunks[band], dataset.counts[band], name !== "wind");
      snapshotBands.set(key, pending);
      if (snapshotBands.size > 15) snapshotBands.delete(snapshotBands.keys().next().value);
    }
    jobs.push(pending.then(points => index.set(band, points)));
  }
  await Promise.all(jobs);
  return {index, ...snapshotInfo(kind)};
}
