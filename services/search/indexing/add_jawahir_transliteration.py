"""Ajoute une translittération latine automatique aux passages Jawāhir.

Le modèle Ichkil vocalise l'arabe OCR hors ligne, puis
`arabic_transliteration.transliterate` produit la forme latine simplifiée. Le
texte arabe imprimé n'est jamais réécrit ; chaque passage reçoit seulement `tr`.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from ichkil import Diacritizer

from indexing.arabic_transliteration import transliterate

ROOT = Path(__file__).resolve().parents[3]
CONTENT = ROOT / "apps/web/src/content/jawahir"
REPORT = ROOT / "data/yawahir-al-maani/out/transliteration-report.json"
METHOD = "ichkil-v0.3+simple-latin-v1"
ARABIC_RE = re.compile(r"[\u0600-\u06ff]")


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def generate() -> dict:
    diacritizer = Diacritizer(num_threads=2)
    pages_written = 0
    passages_count = 0
    residual_arabic: list[str] = []
    samples = []

    for path in sorted(CONTENT.glob("p*.json")):
        page = load_json(path)
        passages = page.get("passages") or []
        changed = False
        if passages:
            for index, passage in enumerate(passages):
                arabic = passage.get("ar") or ""
                if not arabic.strip():
                    continue
                vocalized = diacritizer.diacritize(arabic)
                latin = transliterate(vocalized)
                if passage.get("tr") != latin:
                    passage["tr"] = latin
                    changed = True
                passages_count += 1
                if ARABIC_RE.search(latin):
                    residual_arabic.append(f"p{page['page']}:{index}")
                if page["page"] in (5, 72) and index < 2:
                    samples.append({"page": page["page"], "index": index, "ar": arabic, "vocalized": vocalized, "tr": latin})
            if page.get("translitMethod") != METHOD:
                page["translitMethod"] = METHOD
                changed = True
        else:
            if page.pop("translitMethod", None) is not None:
                changed = True
        if changed:
            path.write_text(json.dumps(page, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            pages_written += 1

    report = {
        "method": METHOD,
        "passages": passages_count,
        "pagesWritten": pages_written,
        "residualArabicInLatin": residual_arabic[:20],
        "residualArabicCount": len(residual_arabic),
        "samples": samples,
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="échoue si la translittération contient encore de l'arabe")
    args = parser.parse_args()
    report = generate()
    print(json.dumps({k: v for k, v in report.items() if k != "samples"}, ensure_ascii=False, indent=2))
    if args.check and report["residualArabicCount"]:
        raise SystemExit(1)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
