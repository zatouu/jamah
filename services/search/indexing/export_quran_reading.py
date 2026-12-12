"""Génère les données de lecture du Coran pour le site (une page par sourate).

Source unique : l'instantané data/quran-v1.json (arabe, français, anglais,
translittération). La bismillah collée au verset 1 des sourates 2..114 (artefact
de l'édition) est retirée du verset et exposée comme préambule à part entière ;
le verset 1:1, qui en est le verset même, est conservé. La sourate 9 n'en a pas.

Usage : py -m indexing.export_quran_reading
"""
import json
import sys
from pathlib import Path

from .quran_documents import FORMAT, SNAPSHOT, strip_leading_bismillah

OUT = Path(__file__).resolve().parents[3] / "apps" / "web" / "src" / "content" / "quran"
FEFF = chr(0xFEFF)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    document = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    if document.get("format") != FORMAT:
        raise ValueError(f"format inattendu : {document.get('format')}")
    verses = document["verses"]
    first = next(v for v in verses if v["surah"] == 1 and v["ayah"] == 1)
    bismillah = first["arabic"].lstrip(FEFF).strip()

    OUT.mkdir(parents=True, exist_ok=True)
    by_surah: dict[int, list] = {}
    for verse in verses:
        by_surah.setdefault(verse["surah"], []).append(verse)

    index = []
    written = 0
    for surah in sorted(by_surah):
        rows = by_surah[surah]
        sample = rows[0]
        out_verses = []
        for row in rows:
            arabic = strip_leading_bismillah(row["arabic"], bismillah, row["surah"], row["ayah"])
            out_verses.append({
                "n": row["ayah"],
                "ar": " ".join(arabic.split()),
                "fr": " ".join(row["french"].split()),
                "en": " ".join(row.get("english", "").split()),
                "tr": " ".join(row.get("tr", "").split()),
                "juz": row.get("juz"),
            })
        payload = {
            "surah": surah,
            "nameFr": sample.get("surahNameFr") or sample.get("surahNameEn"),
            "nameAr": sample["surahNameAr"],
            "nameEn": sample.get("surahNameEn"),
            "revelation": sample.get("revelationType"),
            "nameMeaningEn": sample.get("surahNameTranslation"),
            "verseCount": len(rows),
            # la sourate 1 inclut la bismillah comme verset 1 ; la 9 n'en a pas
            "bismillah": bismillah if surah not in (1, 9) else None,
            "verses": out_verses,
        }
        (OUT / f"surah-{surah}.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        index.append({
            "surah": surah,
            "nameFr": payload["nameFr"],
            "nameAr": payload["nameAr"],
            "nameMeaningEn": payload["nameMeaningEn"],
            "verseCount": len(rows),
            "revelation": sample.get("revelationType"),
        })
        written += len(rows)

    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    print(f"{len(index)} sourates, {written} versets -> {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
