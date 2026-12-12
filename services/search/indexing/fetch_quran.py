"""Récupère le Coran (arabe outhmani + traduction française Hamidullah) et fige un instantané local.

Sources :
- AlQuran Cloud API (https://alquran.cloud/api) : éditions `quran-uthmani` et `fr.hamidullah`,
  avec métadonnées par verset (juz, page, numérotation).
- QuranEnc API (https://quranenc.com) : noms de sourates francisés.

Licence : voir data/quran-LICENSE.md. La traduction Hamidullah est diffusée par Tanzil/AlQuran Cloud
pour usage non commercial avec attribution ; la version validée QuranEnc/Rawwâd sera substituable
dès sa publication (le statut est documenté, décision éditoriale assumée).

Usage : py indexing/fetch_quran.py  (écrit data/quran-v1.json)
"""

import hashlib
import json
import sys
import urllib.request
from pathlib import Path

API_ALQURAN = "https://api.alquran.cloud/v1/quran"
API_QURANENC_NAMES = "https://quranenc.com/api/v1/translations/sowar_names?iso_code=fr"
EXPECTED_VERSES = 6236
EXPECTED_SURAHS = 114
OUT = Path(__file__).resolve().parent.parent / "data" / "quran-v1.json"
USER_AGENT = "jamah-search-quran-snapshot/1.0"


def fetch_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.loads(response.read().decode("utf-8"))


def fetch_edition(edition: str) -> list[dict]:
    payload = fetch_json(f"{API_ALQURAN}/{edition}")
    if payload.get("code") != 200 or not payload.get("data", {}).get("surahs"):
        raise RuntimeError(f"édition invalide : {edition}")
    return payload["data"]["surahs"]


def flatten(surahs: list[dict]) -> dict[str, dict]:
    rows = {}
    for surah in surahs:
        for ayah in surah["ayahs"]:
            rows[f"{surah['number']}:{ayah['numberInSurah']}"] = {"ayah": ayah, "surah": surah}
    return rows


def main() -> int:
    print("Récupération des éditions : quran-uthmani, fr.hamidullah, en.sahih, en.transliteration …")
    arabic = flatten(fetch_edition("quran-uthmani"))
    french = flatten(fetch_edition("fr.hamidullah"))
    english = flatten(fetch_edition("en.sahih"))
    translit = flatten(fetch_edition("en.transliteration"))

    if len(arabic) != EXPECTED_VERSES:
        raise RuntimeError(f"arabe : {len(arabic)} versets au lieu de {EXPECTED_VERSES}")
    missing_fr = sorted(set(arabic) - set(french))
    if missing_fr:
        raise RuntimeError(f"traduction manquante pour {len(missing_fr)} versets, ex. {missing_fr[:3]}")
    missing_en = sorted(set(arabic) - set(english))
    if missing_en:
        raise RuntimeError(f"traduction en manquante pour {len(missing_en)} versets, ex. {missing_en[:3]}")
    missing_tr = sorted(set(arabic) - set(translit))
    if missing_tr:
        raise RuntimeError(f"translittération manquante pour {len(missing_tr)} versets, ex. {missing_tr[:3]}")

    names_fr = fetch_json(API_QURANENC_NAMES)
    if len(names_fr) != EXPECTED_SURAHS:
        print(f"avertissement : {len(names_fr)} noms de sourates reçus au lieu de {EXPECTED_SURAHS}", file=sys.stderr)

    verses = []
    for key in sorted(arabic, key=lambda k: arabic[k]["ayah"]["number"]):
        ar, fr, en = arabic[key], french[key], english[key]
        tr = translit[key]
        surah = ar["surah"]
        verses.append(
            {
                "surah": surah["number"],
                "ayah": ar["ayah"]["numberInSurah"],
                "globalNumber": ar["ayah"]["number"],
                "juz": ar["ayah"].get("juz"),
                "page": ar["ayah"].get("page"),
                "ruku": ar["ayah"].get("ruku"),
                "hizbQuarter": ar["ayah"].get("hizbQuarter"),
                "sajda": bool(ar["ayah"].get("sajda")),
                "surahNameAr": surah["name"],
                "surahNameEn": surah.get("englishName"),
                "surahNameTranslation": surah.get("englishNameTranslation"),
                "surahNameFr": names_fr.get(str(surah["number"])),
                "revelationType": surah.get("revelationType"),
                "arabic": ar["ayah"]["text"].strip(),
                "french": fr["ayah"]["text"].strip(),
                "english": en["ayah"]["text"].strip(),
                "tr": tr["ayah"]["text"].strip(),
            }
        )

    document = {
        "format": "jamah-quran-snapshot-v1",
        "sources": {
            "arabic": "AlQuran Cloud edition quran-uthmani",
            "french": "AlQuran Cloud edition fr.hamidullah",
            "english": "AlQuran Cloud edition en.sahih (Sahih International)",
            "transliteration": "AlQuran Cloud edition en.transliteration",
            "surahNamesFr": "QuranEnc API sowar_names fr",
        },
        "licenseNote": "voir data/quran-LICENSE.md",
        "verseCount": len(verses),
        "verses": verses,
    }
    payload = json.dumps(document, ensure_ascii=False, indent=1)
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    OUT.write_text(payload + "\n", encoding="utf-8")
    print(f"OK : {len(verses)} versets -> {OUT} ({len(payload) / 1048576:.1f} Mo, sha256 {digest[:16]}…)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
