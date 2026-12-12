"""Transformation hadiths → documents de recherche.

Un hadith = un document (unité naturelle, pas de découpage nécessaire).
Français avant arabe dans le texte (meilleure séparation sémantique mesurée pour e5).
"""
import json
from pathlib import Path

SNAPSHOT = Path(__file__).parent.parent / "data" / "hadith-v1.json"

BOOK_NAMES = {
    "bukhari": ("Sahih al-Bukhari", "صحيح البخاري"),
    "muslim": ("Sahih Muslim", "صحيح مسلم"),
}


def load_snapshot() -> dict:
    return json.loads(SNAPSHOT.read_text(encoding="utf-8"))


def build_documents(snapshot: dict) -> list[dict]:
    documents = []
    for book, data in snapshot["books"].items():
        name_fr, name_ar = BOOK_NAMES.get(book, (book, book))
        for hadith in data["hadiths"]:
            number = hadith["number"]
            num_display = int(number) if float(number).is_integer() else number
            documents.append({
                "id": f"hadith:{book}:{number}",
                "kind": "hadith",
                "lang": "mixed",
                "status": "published",
                "title": f"{name_fr} {num_display}",
                "title_ar": f"{name_ar} {num_display}",
                "title_en": f"{name_fr} {num_display}",
                "text": f"{hadith['french']}\n\n{hadith['arabic']}",
                "text_fr": hadith["french"],
                "text_ar": hadith["arabic"],
                "text_en": hadith.get("english") or None,
                "section": "islam/hadiths",
                "work": name_fr,
                "source_nature": "documented",
                "refs": [f"livre:{book}", f"hadith:{number}", f"recueil:{name_fr}"],
            })
    return documents
