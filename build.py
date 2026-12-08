"""Gera a distribuição HTML independente a partir do cadastro histórico."""
import argparse
import csv
import json
from datetime import date
from pathlib import Path
from tempfile import gettempdir

from snapshots import snapshots

ROOT = Path(__file__).resolve().parent


def cadastro(originais):
    def ler(nome, encoding):
        with (originais / nome).open(encoding=encoding, newline="") as arquivo:
            return list(csv.reader(arquivo, delimiter=";"))[1:]

    sedes = {codigo: (float(lat), float(lon)) for codigo, lat, lon in
             ler("Sedes_Coordenadas_Municipios.csv", "utf-8-sig")}
    municipios = [[codigo, uf, nome, *sedes[codigo]] for codigo, uf, nome in
                  ler("Codigo_Nome_Municipios.txt", "cp1252")]
    if len(municipios) != 5570 or len({m[0] for m in municipios}) != 5570:
        raise ValueError("Esperavam-se 5.570 códigos municipais distintos")
    return municipios


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--originais", type=Path, required=True)
    parser.add_argument("--saida", type=Path, default=ROOT / "solisio.html")
    parser.add_argument("--cache-atlas", type=Path, default=Path(gettempdir()) / "solisio-oficial",
                        help="Diretório local para os arquivos oficiais nacionais.")
    parser.add_argument("--data-copia", type=date.fromisoformat, default=date.today(),
                        help="Data de preparação da cópia, no formato AAAA-MM-DD.")
    args = parser.parse_args()
    logo = (ROOT / "solisio.svg").read_text(encoding="utf-8").strip()

    from urllib.parse import quote
    html = (ROOT / "solisio.template.html").read_text(encoding="utf-8")
    html = html.replace("@@LICENSE@@", (ROOT / "LICENSE").read_text(encoding="utf-8").strip())
    html = html.replace("@@LOGO@@", logo)
    html = html.replace("@@FAVICON@@", quote(logo, safe=""))
    html = html.replace("@@MUNICIPIOS@@", json.dumps(
        cadastro(args.originais), ensure_ascii=False, separators=(",", ":")
    ).replace("<", "\\u003c"))
    html = html.replace("@@COORDINATES@@", (ROOT / "coordinates.js").read_text(encoding="utf-8"))
    html = html.replace("@@CHART@@", (ROOT / "chart.js").read_text(encoding="utf-8"))
    html = html.replace("@@CLIPBOARD@@", (ROOT / "clipboard.js").read_text(encoding="utf-8"))
    catalog = snapshots(args.originais, args.cache_atlas, args.data_copia)
    html = html.replace("@@SNAPSHOTS@@", json.dumps(catalog, ensure_ascii=False, separators=(",", ":")))
    html = html.replace("@@SNAPSHOT_JS@@", (ROOT / "snapshots.js").read_text(encoding="utf-8"))
    html = html.replace("@@LIVE@@", (ROOT / "live.js").read_text(encoding="utf-8"))
    html = html.replace("@@APP@@", (ROOT / "solisio.js").read_text(encoding="utf-8"))
    args.saida.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    main()
