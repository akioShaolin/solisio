"""Empacota o HTML do Solísio em um APK Android assinado com a chave de desenvolvimento."""
import argparse
import os
import shutil
import subprocess
from contextlib import contextmanager
from pathlib import Path
from tempfile import gettempdir
from uuid import uuid4
from zipfile import ZIP_DEFLATED, ZipFile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent


@contextmanager
def build_directory():
    directory = Path(gettempdir()) / ("solisio-apk-" + uuid4().hex)
    directory.mkdir()
    try:
        yield directory
    finally:
        shutil.rmtree(directory)


def launcher_icon(destination):
    logo = ET.parse(ROOT.parent / "solisio.svg").getroot()
    ns = {"s": "http://www.w3.org/2000/svg"}
    circle = logo.find("s:circle", ns)
    x, y, r = (int(circle.attrib[key]) for key in ("cx", "cy", "r"))
    disc = f"M{x-r},{y} a{r},{r} 0,1 0,{2*r},0 a{r},{r} 0,1 0,{-2*r},0 Z"
    group = logo.find("s:g", ns)
    shapes = [(circle.attrib["fill"], disc)]
    shapes.extend((group.attrib["fill"], p.attrib["d"]) for p in group.findall("s:path", ns))
    _, _, width, height = logo.attrib["viewBox"].split()
    vector = ET.Element("vector", {
        "xmlns:android": "http://schemas.android.com/apk/res/android",
        "android:width": "48dp", "android:height": "48dp",
        "android:viewportWidth": width, "android:viewportHeight": height})
    for color, path in shapes:
        ET.SubElement(vector, "path", {"android:fillColor": color, "android:pathData": path})
    ET.ElementTree(vector).write(destination, encoding="utf-8", xml_declaration=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jdk", type=Path, required=True)
    parser.add_argument("--build-tools", type=Path, required=True)
    parser.add_argument("--android-jar", type=Path, required=True)
    parser.add_argument("--saida", type=Path, required=True, help="Caminho de saída para Solisio-Android.apk")
    parser.add_argument("--chave-de-teste", type=Path, required=True,
                        help="Keystore de desenvolvimento fora da pasta do repositório")
    args = parser.parse_args()
    platform = args.android_jar.resolve(strict=True)
    tools = args.build_tools.resolve(strict=True)
    jdk = args.jdk.resolve(strict=True) / "bin"
    key = args.chave_de_teste.resolve()
    if key.is_relative_to(ROOT.parent):
        parser.error("Guarde a chave de teste fora do repositório.")
    output = args.saida.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)

    def run(program, *arguments):
        if os.name == "nt":
            program = program.with_suffix(".exe")
        subprocess.run([str(program), *map(str, arguments)], check=True)

    with build_directory() as build:
        drawable = build / "res" / "drawable"
        drawable.mkdir(parents=True)
        launcher_icon(drawable / "solisio.xml")
        assets = build / "assets"
        assets.mkdir()
        shutil.copyfile(ROOT.parent / "solisio.html", assets / "solisio.html")
        apk = build / "app.apk"
        resources = build / "res.zip"
        run(tools / "aapt2", "compile", "--dir", drawable.parent, "-o", resources)
        run(tools / "aapt2", "link", "-I", platform, "--manifest", ROOT / "AndroidManifest.xml",
            "-A", assets, "-o", apk, resources)
        classes = build / "classes"
        classes.mkdir()
        run(jdk / "javac", "-encoding", "UTF-8", "-source", "8", "-target", "8",
            "-bootclasspath", platform, "-d", classes, ROOT / "MainActivity.java")
        run(jdk / "java", "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8",
            "--lib", platform, "--min-api", "26", "--output", build,
            *sorted(classes.rglob("*.class")))
        with ZipFile(apk, "a", compression=ZIP_DEFLATED) as archive:
            archive.write(build / "classes.dex", "classes.dex")
        aligned = build / "aligned.apk"
        run(tools / "zipalign", "-f", "4", apk, aligned)
        if not key.exists():
            key.parent.mkdir(parents=True, exist_ok=True)
            run(jdk / "keytool", "-genkeypair", "-keystore", key, "-storepass", "android",
                "-keypass", "android", "-alias", "androiddebugkey", "-keyalg", "RSA",
                "-keysize", "2048", "-validity", "3650", "-dname", "CN=Solisio Local Debug")
        signer = tools / "lib/apksigner.jar"
        signed = build / "signed.apk"
        run(jdk / "java", "-jar", signer, "sign", "--ks", key, "--ks-pass", "pass:android",
            "--ks-key-alias", "androiddebugkey", "--out", signed, aligned)
        run(jdk / "java", "-jar", signer, "verify", "--verbose", signed)
        with ZipFile(signed) as archive:
            if archive.read("assets/solisio.html") != (ROOT.parent / "solisio.html").read_bytes():
                raise ValueError("O HTML do APK diverge da compilação web.")
        shutil.copyfile(signed, output)
        print(output)


if __name__ == "__main__":
    main()
