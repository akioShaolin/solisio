"""Prepara a cópia privada das grades nacionais oficiais usada na validação local."""
import base64
import csv
import gzip
import hashlib
import io
import math
from collections import defaultdict
from contextlib import contextmanager
from pathlib import Path
import shutil
import struct
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen
from zipfile import ZipFile


LABREN = "https://labren.ccst.inpe.br/projetos/atlas_2017/"
CEPEL = "https://novoatlas.cepel.br/wp-content/uploads/2017/03/"
SOLAR_EDITION = "Atlas Brasileiro de Energia Solar · INPE/LABREN · 2ª edição (2017)"
WIND_EDITION = "Atlas Eólico Brasileiro · CEPEL · Simulações 2013 · média anual a 100 m"
MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC ANNUAL".split()
# Datas HTTP Last-Modified dos arquivos nacionais e SHA-256 dos CSVs descompactados.
# Fixar a versão impede que uma alteração silenciosa de unidades ou cobertura chegue à interface.
PRODUCTS = {
    "horizontal": (LABREN + "GLOBAL_HORIZONTAL_(csv).zip", "GLOBAL_HORIZONTAL/global_horizontal_means.csv",
                   "8932de988c7feddc4b13d31f09c6128fad3b041f3769d950deb0869db2c93028", "2019-02-20"),
    "tilt": (LABREN + "TILTED_LATITUDE_(csv).zip", "TILTED_LATITUDE/tilted_latitude_means.csv",
             "737b35cd7dcc9134c28b209bf595590b49302bd90a8a4b0e4f1b428e712037f6", "2019-02-20"),
    "wind": (CEPEL + "dados_gerais_Brasil.csv", "dados_gerais_Brasil.csv",
             "10b448f4692ad4961e45f1c50a8978b0cd16cdfa5188a822ffff3898c389dd45", "2024-02-28"),
}


@contextmanager
def csv_bytes(path, member):
    if path.suffix.lower() == ".zip":
        with ZipFile(path) as archive, archive.open(member) as source:
            yield source
    else:
        with path.open("rb") as source:
            yield source


def verify_csv(path, member, digest):
    with csv_bytes(path, member) as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            raise ValueError(f"O CSV {member} diverge da edição nacional validada.")


def obtain(url, member, digest, originals, cache):
    name = url.rsplit("/", 1)[1]
    for path in (originals / member, originals / name, cache / name):
        if path.is_file():
            verify_csv(path, member, digest)
            return path
    cache.mkdir(parents=True, exist_ok=True)
    request = Request(url, headers={"User-Agent": "Solisio/1 (validacao local de dados oficiais)"})
    with NamedTemporaryFile(dir=cache, suffix=Path(name).suffix, delete=False) as tmp:
        path = Path(tmp.name)
    try:
        with urlopen(request, timeout=120) as response, path.open("wb") as output:
            shutil.copyfileobj(response, output)
        verify_csv(path, member, digest)
        path.replace(cache / name)
    finally:
        path.unlink(missing_ok=True)
    return cache / name


def pack_grid(path, member, solar):
    # Double para coordenadas e métricas eólicas preserva a precisão do CSV.
    # Irradiação em Wh/m²/dia é inteira na fonte. 65535 representa ausência.
    layout = struct.Struct("<Idd13H" if solar else "<Idd3d")
    columns = ["ID", "LAT", "LON", *MONTHS] if solar else [
        "FID", "LAT", "LONG", "V_100m", "fator_c", "fator_k"]
    bands = defaultdict(bytearray)
    count = 0
    with csv_bytes(path, member) as stream, io.TextIOWrapper(stream, encoding="utf-8-sig", newline="") as text:
        reader = csv.reader(text, delimiter=";" if solar else ",")
        header = next(reader)
        indices = [header.index(col) for col in columns]
        for row in reader:
            if not row:
                continue
            identifier, lat, lon, *raw = (row[index] for index in indices)
            latitude = float(lat)
            values = []
            for item in raw:
                value = float(item) if item.strip() else math.nan
                if math.isnan(value) or value == -9999:
                    values.append(65535 if solar else math.nan)
                elif solar:
                    if not value.is_integer() or not 0 <= value < 65535:
                        raise ValueError(f"Irradiação inválida no ponto {identifier}.")
                    values.append(int(value))
                else:
                    if not math.isfinite(value) or value < 0:
                        raise ValueError(f"Métrica eólica inválida no ponto {identifier}.")
                    values.append(value)
            bands[math.floor(latitude * 10)].extend(layout.pack(int(identifier), latitude, float(lon), *values))
            count += 1
    if count != (72272 if solar else 400194):
        raise ValueError(f"Cobertura nacional incompleta em {member} ({count} linhas).")
    counts, chunks = {}, {}
    for band, block in sorted(bands.items()):
        # Aproximar bytes de mesma posição antes do gzip melhora a compressão das colunas.
        shuffled = b"".join(block[offset::layout.size] for offset in range(layout.size))
        counts[band] = len(block) // layout.size
        chunks[band] = base64.b64encode(gzip.compress(shuffled, compresslevel=6, mtime=0)).decode("ascii")
    return {"total": count, "counts": counts, "chunks": chunks}


def snapshots(originals, cache, prepared):
    catalog = {"version": 1, "prepared": prepared.isoformat(), "datasets": {}}
    for kind, (url, member, digest, modified) in PRODUCTS.items():
        path = obtain(url, member, digest, originals, cache)
        solar = kind != "wind"
        dataset = pack_grid(path, member, solar)
        dataset.update(edition=SOLAR_EDITION if solar else WIND_EDITION, url=url,
                       fileModified=modified, sha256=digest)
        catalog["datasets"][kind] = dataset
    return catalog
