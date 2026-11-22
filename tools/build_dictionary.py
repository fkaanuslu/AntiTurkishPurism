#!/usr/bin/env python3
"""dictionary.xlsx -> extension/data/dictionary.js

Kullanım:
    python tools/build_dictionary.py

Excel düzeni (ilk sayfa):
    A sütunu: Uydurukça kelime. İsteğe bağlı not parantez içinde: "eş (kadın)", "Ekim (ay)".
              Büyük harfle başlayan kelime yalnızca büyük harfle yazıldığında eşleşir (ay adları gibi).
    B sütunu: Türkçe karşılıklar. Virgül ya da noktalı virgülle ayrılır.
              Alan etiketi parantez içinde yazılabilir: "zamir (dilb.)".

Aynı kelime birden çok satırda geçerse karşılıklar birleştirilir.
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path

# Windows konsolları (cp1252 vb.) Türkçe harflerde çökmesin.
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

try:
    import openpyxl
except ImportError:  # pragma: no cover
    sys.exit("openpyxl gerekli: python -m pip install openpyxl")

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "dictionary.xlsx"
OUTPUT = ROOT / "extension" / "data" / "dictionary.js"
SOURCE_URL = "https://turkalemiyiz.com/sozluk"

LABELS = {
    "huk.": "hukuk",
    "dilb.": "dil bilgisi",
    "fels.": "felsefe",
    "tıp": "tıp",
    "biy.": "biyoloji",
    "coğr.": "coğrafya",
    "coğ.": "coğrafya",
    "sosyo.": "sosyoloji",
    "edeb.": "edebiyat",
    "kim.": "kimya",
    "zooloji": "zooloji",
    "siy.": "siyaset",
    "mat.": "matematik",
}

NOTE_RE = re.compile(r"^(?P<word>.*?)\s*\((?P<note>[^()]+)\)\s*$")
PAREN_RE = re.compile(r"\(([^()]*)\)")
SPACE_RE = re.compile(r"\s+")


def clean(text: object) -> str:
    value = unicodedata.normalize("NFC", str(text or ""))
    value = value.replace(" ", " ").replace("’", "'").replace("‘", "'")
    return SPACE_RE.sub(" ", value).strip()


def split_top(text: str) -> list[str]:
    """Virgül, noktalı virgül ve '. ' ile böl; parantez içine dokunma."""
    parts: list[str] = []
    depth = 0
    buf = ""
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        if depth == 0 and (ch in ",;" or (ch == "." and text[i + 1 : i + 2] == " ")):
            parts.append(buf)
            buf = ""
        else:
            buf += ch
        i += 1
    parts.append(buf)
    return [p.strip() for p in parts if p.strip()]


def expand_shared_tail(text: str) -> list[str]:
    """'mekan- mevkî- adres bildir' -> mekan bildir, mevkî bildir, adres bildir"""
    pieces = [p.strip() for p in re.split(r"\s*-\s+", text) if p.strip()]
    if len(pieces) < 2 or any(" " in p for p in pieces[:-1]):
        return [text]
    last_words = pieces[-1].split(" ")
    if len(last_words) < 2:
        return [text]
    tail = " ".join(last_words[1:])
    return [f"{p} {tail}" for p in pieces[:-1]] + [pieces[-1]]


def parse_glosses(raw: str, warnings: list[str], word: str) -> list[tuple[str, str | None]]:
    out: list[tuple[str, str | None]] = []
    for item in split_top(clean(raw)):
        labels = []
        for inner in PAREN_RE.findall(item):
            for piece in re.split(r"[,/]", inner):
                piece = piece.strip()
                if piece:
                    labels.append(LABELS.get(piece, piece))
        text = PAREN_RE.sub(" ", item)
        text = SPACE_RE.sub(" ", text).strip(" -–—.")
        if not text:
            continue
        label = ", ".join(dict.fromkeys(labels)) or None
        for gloss in expand_shared_tail(text):
            gloss = gloss.strip(" -–—.")
            if not gloss:
                continue
            if re.search(r"[0-9\"“”…\[\]{}<>]", gloss):
                warnings.append(f"{word}: tuhaf karakter -> {gloss!r}")
            out.append((gloss, label))
    return out


def parse_word(raw: str) -> tuple[str, str | None]:
    text = clean(raw)
    match = NOTE_RE.match(text)
    if match and match.group("word").strip():
        return clean(match.group("word")), clean(match.group("note"))
    return text, None


def build() -> dict:
    if not SOURCE.exists():
        sys.exit(f"Bulunamadı: {SOURCE}")
    workbook = openpyxl.load_workbook(SOURCE, read_only=True, data_only=True)
    sheet = workbook.worksheets[0]

    order: list[str] = []
    entries: dict[str, dict] = {}
    warnings: list[str] = []
    rows = 0

    for index, row in enumerate(sheet.iter_rows(min_row=1, values_only=True), start=1):
        if not row or row[0] is None:
            continue
        left = clean(row[0])
        right = clean(row[1] if len(row) > 1 else "")
        if index == 1 and left.casefold() in {"uydurukça", "uydurukca"}:
            continue
        if not left:
            continue
        if not right:
            warnings.append(f"satır {index}: '{left}' için karşılık yok, atlandı")
            continue
        rows += 1
        word, note = parse_word(left)
        glosses = parse_glosses(right, warnings, word)
        if not glosses:
            warnings.append(f"satır {index}: '{left}' karşılığı okunamadı")
            continue

        key = word.casefold()
        entry = entries.get(key)
        if entry is None:
            entry = {"u": word, "groups": {}}
            entries[key] = entry
            order.append(key)
        group = entry["groups"].setdefault(note or "", [])
        seen = {g for g, _ in group}
        for gloss, label in glosses:
            if gloss not in seen:
                group.append((gloss, label))
                seen.add(gloss)

    workbook.close()

    result = []
    for key in order:
        entry = entries[key]
        groups = []
        for note, items in entry["groups"].items():
            group: dict = {"t": [g for g, _ in items]}
            labels = [l for _, l in items]
            if any(labels):
                group["l"] = labels
            if note:
                group["n"] = note
            groups.append(group)
        record: dict = {"u": entry["u"], "s": groups}
        first = entry["u"][:1]
        if first and first != first.lower():
            record["cap"] = True
        result.append(record)

    body = json.dumps(result, ensure_ascii=False, separators=(",", ":"))
    digest = hashlib.sha1(body.encode("utf-8")).hexdigest()[:10]
    return {
        "payload": {"source": SOURCE_URL, "version": digest, "count": len(result), "entries": result},
        "rows": rows,
        "warnings": warnings,
    }


def main() -> None:
    built = build()
    payload = built["payload"]
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    text = (
        "/* Bu dosya tools/build_dictionary.py ile dictionary.xlsx'ten üretilir. Elle düzenlemeyin. */\n"
        "globalThis.ATP_DICTIONARY = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{built['rows']} satır okundu, {payload['count']} madde yazıldı -> {OUTPUT.relative_to(ROOT)}")
    print(f"sürüm: {payload['version']}  boyut: {OUTPUT.stat().st_size / 1024:.1f} KB")
    for warning in built["warnings"]:
        print("uyarı:", warning)


if __name__ == "__main__":
    main()
