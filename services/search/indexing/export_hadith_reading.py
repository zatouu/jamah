"""Génère les données de lecture des hadiths pour le site (une page par livre).

Découpage par livre (كتاب) d'après section_details des métadonnées de la source :
98 livres pour Bukhari, 57 pour Muslim — granularité naturelle, pages de taille
raisonnable, ancre par hadith (#h<numéro global>) pour les liens de recherche.
Les noms de livres ne sont pas repris : anglais seulement dans la source —
traduction éditoriale à valider séparément.

Usage : py -m indexing.export_hadith_reading
"""
import json
import sys
from pathlib import Path

from .hadith_documents import load_snapshot

OUT = Path(__file__).resolve().parents[3] / "apps" / "web" / "src" / "content" / "hadiths"

BOOK_NAMES = {
    "bukhari": ("Sahih al-Bukhari", "صحيح البخاري"),
    "muslim": ("Sahih Muslim", "صحيح مسلم"),
}


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    snapshot = load_snapshot()
    OUT.mkdir(parents=True, exist_ok=True)

    index: dict = {}
    total_written = 0
    for book, data in snapshot["books"].items():
        name_fr, name_ar = BOOK_NAMES.get(book, (book, book))
        details = data["metadata"]["section_details"]
        names_en = data["metadata"].get("sections", {})
        # sections triées par numéro, bornes globales ; la section 0 est vide dans la source
        sections = []
        for key in sorted(details, key=lambda k: int(k)):
            first, last = int(details[key]["hadithnumber_first"]), int(details[key]["hadithnumber_last"])
            if first and last:
                sections.append({"n": int(key), "first": first, "last": last})

        # regrouper les hadiths par section via leur numéro global
        by_section: dict[int, list] = {s["n"]: [] for s in sections}
        orphans = []
        for hadith in data["hadiths"]:
            number = int(float(hadith["number"]))
            home = next((s for s in sections if s["first"] <= number <= s["last"]), None)
            if home is None:
                # Trous de bornes dans les métadonnées sources : rattachement au livre
                # immédiatement précédent (position réelle dans les éditions imprimées).
                home = next((s for s in reversed(sections) if s["last"] < number), None)
            if home is None:
                orphans.append(number)
                continue
            by_section[home["n"]].append({
                "n": number,
                "ar": hadith["arabic"].strip(),
                "fr": hadith["french"].strip(),
                "en": (hadith.get("english") or "").strip(),
            })
        if orphans:
            print(f"{book}: {len(orphans)} hadiths hors sections, ex. {orphans[:5]}")

        for section in sections:
            hadiths = by_section[section["n"]]
            if not hadiths:
                continue
            payload = {
                "collection": book,
                "section": section["n"],
                "nameFr": name_fr,
                "nameAr": name_ar,
                "hadiths": sorted(hadiths, key=lambda h: h["n"]),
            }
            (OUT / f"{book}-{section['n']}.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            section["count"] = len(hadiths)
            total_written += len(hadiths)
        for section in sections:
            section["nameEn"] = names_en.get(str(section["n"])) or None
        index[book] = {"nameFr": name_fr, "nameAr": name_ar, "sections": [s for s in sections if s.get("count")]}

    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    print(f"écrit : {total_written} hadiths dans {sum(len(c['sections']) for c in index.values())} livres")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
