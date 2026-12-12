"""Récupère les recueils de hadiths (arabe + français) et fige un instantané local.

Source : fawazahmed0/hadith-api (domaine public, voir data/hadith-LICENSE.md).
Usage : py -m indexing.fetch_hadith
"""
import json
import sys
import time
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

BASE = "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions"
# Recueils retenus : les deux Sahih d'abord (validation utilisateur avant extension)
BOOKS = ["bukhari", "muslim"]
OUT = Path(__file__).parent.parent / "data" / "hadith-v1.json"


def fetch(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "jamah-search/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        return json.loads(resp.read())


def main() -> int:
    snapshot = {"version": 1, "source": BASE, "books": {}}
    for book in BOOKS:
        arabic = fetch(f"{BASE}/ara-{book}.json")
        time.sleep(1)
        french = fetch(f"{BASE}/fra-{book}.json")
        time.sleep(1)
        english = fetch(f"{BASE}/eng-{book}.json")
        fr_by_number = {h["hadithnumber"]: h for h in french["hadiths"]}
        en_by_number = {h["hadithnumber"]: h for h in english["hadiths"]}
        hadiths = []
        missing_fr = 0
        missing_en = 0
        for ar in arabic["hadiths"]:
            fr = fr_by_number.get(ar["hadithnumber"])
            if not fr or not fr.get("text", "").strip():
                missing_fr += 1
                continue
            en = en_by_number.get(ar["hadithnumber"])
            if not en or not en.get("text", "").strip():
                missing_en += 1
            hadiths.append({
                "book": book,
                "number": ar["hadithnumber"],
                "arabic": ar["text"].strip(),
                "french": fr["text"].strip(),
                "english": (en["text"].strip() if en and en.get("text") else ""),
                "reference": ar.get("reference", {}),
                "grades": fr.get("grades") or ar.get("grades") or [],
            })
        snapshot["books"][book] = {
            "metadata": arabic.get("metadata", {}),
            "count": len(hadiths),
            "missing_french": missing_fr,
            "missing_english": missing_en,
            "hadiths": hadiths,
        }
        print(f"{book}: {len(hadiths)} hadiths ar+fr (sans fr: {missing_fr}, sans en: {missing_en})")
        time.sleep(1)
    OUT.write_text(json.dumps(snapshot, ensure_ascii=False, indent=1), encoding="utf-8")
    total = sum(b["count"] for b in snapshot["books"].values())
    print(f"instantané {OUT} : {total} hadiths au total")
    return 0


if __name__ == "__main__":
    sys.exit(main())
