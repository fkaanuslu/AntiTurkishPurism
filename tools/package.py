#!/usr/bin/env python3
"""Eklentiyi denetler ve Chrome Web Mağazası'na yüklenecek ZIP'i üretir.

Kullanım:
    python tools/package.py            # denetle + dist/turkceye-suikast-<sürüm>.zip
    python tools/package.py --check    # yalnız denetle

Denetimler: manifest JSON'u, ad/açıklama uzunlukları, sürüm biçimi, manifestte
adı geçen tüm dosyaların varlığı, simge boyutları, HTML'lerin yüklediği yerel dosyalar,
uzak betik kullanılmadığı.
"""

from __future__ import annotations

import json
import re
import sys
import zipfile
from pathlib import Path

# Windows konsolları (cp1252 vb.) Türkçe harflerde çökmesin.
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
EXT = ROOT / "extension"
DIST = ROOT / "dist"
IGNORE = {".DS_Store", "Thumbs.db", "desktop.ini"}


def fail(errors: list[str], message: str) -> None:
    errors.append(message)


def check() -> dict:
    errors: list[str] = []
    manifest_path = EXT / "manifest.json"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        sys.exit(f"manifest.json okunamadı: {exc}")

    if manifest.get("manifest_version") != 3:
        fail(errors, "manifest_version 3 olmalı")
    name = manifest.get("name", "")
    if not name or len(name) > 75:
        fail(errors, f"name 1-75 karakter olmalı (şu an {len(name)})")
    desc = manifest.get("description", "")
    if not desc or len(desc) > 132:
        fail(errors, f"description 1-132 karakter olmalı (şu an {len(desc)})")
    version = manifest.get("version", "")
    if not re.fullmatch(r"(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){0,3}", version) or any(int(p) > 65535 for p in version.split(".")):
        fail(errors, f"version biçimi geçersiz: {version!r}")

    referenced: set[str] = set()
    referenced.add(manifest.get("background", {}).get("service_worker", ""))
    referenced.add(manifest.get("action", {}).get("default_popup", ""))
    referenced.update(manifest.get("action", {}).get("default_icon", {}).values())
    referenced.update(manifest.get("icons", {}).values())
    for script in manifest.get("content_scripts", []):
        referenced.update(script.get("js", []))
        referenced.update(script.get("css", []))
    referenced.discard("")
    for rel in sorted(referenced):
        if not (EXT / rel).is_file():
            fail(errors, f"manifestte geçen dosya yok: {rel}")

    try:
        from PIL import Image

        for size, rel in manifest.get("icons", {}).items():
            with Image.open(EXT / rel) as im:
                if im.size != (int(size), int(size)):
                    fail(errors, f"{rel} {size}x{size} olmalı, {im.size[0]}x{im.size[1]}")
    except ImportError:
        print("uyarı: Pillow yok, simge boyutları denetlenmedi")

    for html in EXT.rglob("*.html"):
        text = html.read_text(encoding="utf-8")
        for ref in re.findall(r'(?:src|href)="([^"#?]+)', text):
            if re.match(r"^(https?:|mailto:|data:)", ref):
                if re.search(r"<script[^>]+src=\"https?:", text):
                    fail(errors, f"{html.relative_to(EXT)}: uzak betik kullanılamaz")
                continue
            if not (html.parent / ref).resolve().is_file():
                fail(errors, f"{html.relative_to(EXT)}: bulunamayan dosya {ref}")
        if re.search(r"<script(?![^>]*\bsrc=)[^>]*>\s*\S", text):
            fail(errors, f"{html.relative_to(EXT)}: satır içi <script> MV3 CSP ile çalışmaz")

    for js in EXT.rglob("*.js"):
        text = js.read_text(encoding="utf-8")
        if re.search(r"\beval\s*\(|new Function\s*\(", text):
            fail(errors, f"{js.relative_to(EXT)}: eval/new Function kullanılmamalı")

    perms = set(manifest.get("permissions", []))
    code = "\n".join(p.read_text(encoding="utf-8") for p in EXT.rglob("*.js"))
    for perm, needle in {"storage": "chrome.storage", "scripting": "chrome.scripting", "tabs": "chrome.tabs.query"}.items():
        if perm in perms and needle not in code:
            fail(errors, f"'{perm}' izni isteniyor ama kodda kullanılmıyor (mağaza reddi sebebi)")

    if errors:
        print("DENETİM BAŞARISIZ:")
        for e in errors:
            print("  -", e)
        sys.exit(1)
    print(f"Denetim tamam: {name} {version} ({len(desc)}/132 karakter açıklama)")
    return manifest


def package(manifest: dict) -> Path:
    DIST.mkdir(exist_ok=True)
    out = DIST / f"turkceye-suikast-{manifest['version']}.zip"
    if out.exists():
        out.unlink()
    files = sorted(p for p in EXT.rglob("*") if p.is_file() and p.name not in IGNORE)
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for path in files:
            zf.write(path, path.relative_to(EXT).as_posix())
    size = out.stat().st_size / 1024
    print(f"{len(files)} dosya -> {out.relative_to(ROOT)} ({size:.0f} KB)")
    return out


if __name__ == "__main__":
    m = check()
    if "--check" not in sys.argv:
        package(m)
