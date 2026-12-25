"""Transformation des 9 recueils poétiques (diwans) en documents d'indexation.

Sources :
- `apps/web/src/content/<slug>/p*.json` — arabe vocalisé vérifié, translittération
  communautaire et traduction française (officielle diwans 1-3, chantier pour 4-9),
  déjà fusionnées pour la liseuse — source de vérité du site ;
- `data/telegram-baye/out/diwane.db` — traductions anglaises officielles des diwans 1-3
  (application « ad-Dawâwîn as-Sitt ») ;
- `apps/web/src/content/<slug>/translations-en.json` — traductions anglaises du chantier
  (diwans 4-9), clés `page:index` comme les surcharges françaises, lues si présentes.

Design — calqué sur le design éprouvé du Coran (quran_documents.py) :
- l'unité est un groupe de versets d'un même poème (~1600 caractères fr+ar au plus,
  recouvrement d'un verset entre chunks consécutifs) : assez de contexte pour que
  l'embedding e5 soit significatif — un vers isolé est souvent une formule de refrain —
  et jamais de coupure en travers d'un poème ;
- `text` = bloc français d'abord puis arabe (ordre mesuré : e5 représente mal l'arabe
  vocalisé qui consomme tout le budget de tokens ; le français sépare pertinent/bruit
  y compris pour des requêtes arabes) ;
- numéros de versets en incrustation comme pour le Coran — ﴾n﴿ en arabe, [n] en fr/en/tr —
  ce qui permet au moteur d'aligner les citations dans la langue de l'interface ;
  la numérotation repart à 1 dans chaque poème, les refs lèvent l'ambiguïté ;
- `kind: poem` ; `url` vers la page de la liseuse (dérivation côté site dans
  deriveReadingTarget à partir de l'identifiant).
"""

import json
import re
import sqlite3
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
CONTENT = ROOT / "apps" / "web" / "src" / "content"
DB = ROOT / "data" / "telegram-baye" / "out" / "diwane.db"

MAX_CHARS = 1600  # budget embedding e5 (~512 tokens) — même compromis mesuré que le Coran
OVERLAP_VERSES = 1

ORNATE_OPEN = chr(0xFD3E)
ORNATE_CLOSE = chr(0xFD3F)
EASTERN_ZERO = 0x0660

# slug → (book_id dans diwane.db, nom affiché fr/ar/en)
DIWANS: dict[str, tuple[int, str, str, str]] = {
    "diwan1-taysir": (1, "Taysîr al-Wusûl — Dîwân 1", "تيسير الوصول — الديوان ١", "Taysir al-Wusul — Diwan 1"),
    "diwan2-iksir": (2, "Iksîr as-Saʿâdât — Dîwân 2", "إكسير السعادات — الديوان ٢", "Iksir as-Sa'adat — Diwan 2"),
    "diwan3-salwat": (3, "Salwat ash-Shujūn — Dîwân 3", "سلوة الشجون — الديوان ٣", "Salwat ash-Shujun — Diwan 3"),
    "diwan4-awthaq": (4, "Awthaq al-ʿUrā — Dîwân 4", "أوثق العرى — الديوان ٤", "Awthaq al-Ura — Diwan 4"),
    "diwan5-shifa": (5, "Shifâ al-Asqâm — Dîwân 5", "شفاء الأسقام — الديوان ٥", "Shifa al-Asqam — Diwan 5"),
    "diwan6-manasik": (6, "Manâsik Ahl al-Widâd — Dîwân 6", "مناسك أهل الوداد — الديوان ٦", "Manasik Ahl al-Widad — Diwan 6"),
    "kanz-al-arifin": (7, "Kanz al-ʿÂrifîn", "كنز العارفين", "Kanz al-Arifin"),
    "nur-al-haqq": (8, "Nûr al-Haqq", "نور الحق", "Nur al-Haqq"),
    "sayr-al-qalb": (9, "Sayr al-Qalb", "سير القلب", "Sayr al-Qalb"),
}

# Œuvres de la liseuse sans entrée dans diwane.db — contenu JSON seul (mêmes champs ar/fr/tr).
# slug → (nom affiché fr/ar/en). Les ids suivent le même motif diwan:<slug>:<page>:<vers> —
# le lien de recherche vers bibliotheque/ouvrages/<slug>/<page> est ainsi automatique.
JSON_WORKS = {
    "ruh-al-adab": ("Rūḥ al-Adab", "روح الأدب", "Ruh al-Adab"),
}

AUTHOR = "Cheikh Ibrâhîm Niass"
AUTHOR_AR = "الشيخ إبراهيم نياس"


def eastern_digits(number: int) -> str:
    return "".join(chr(EASTERN_ZERO + int(digit)) for digit in str(number))


def verse_marker_ar(number: int) -> str:
    return f" {ORNATE_OPEN}{eastern_digits(number)}{ORNATE_CLOSE}"


def load_english_official(db_path: Path = DB) -> dict[tuple[int, int, int], str]:
    """Traductions anglaises officielles de la base canonique, clés (book_id, poem_order, verse_index).

    Même ordre que le générateur de la liseuse : poemes par tree_path.child, versets par ord —
    la clé (page, index) des fichiers de la liseuse est ainsi respectée.
    """
    table: dict[tuple[int, int, int], str] = {}
    if not db_path.exists():
        return table

    def clean_ar(text: str) -> str:
        # identique au générateur de la liseuse : l'index des versets doit aligner exactement
        text = re.sub(r"ـ+", "", text or "")
        return "\n".join(line.strip() for line in text.split("\n") if line.strip())

    db = sqlite3.connect(db_path)
    for book_id in {book for book, *_rest in DIWANS.values()}:
        kids = [r[0] for r in db.execute("SELECT child FROM tree_path WHERE parent=? ORDER BY child", (book_id,))]
        page = 0
        for kid in kids:
            rows = db.execute(
                "SELECT verse_text_ar, traduction_en FROM verses WHERE book_id=? ORDER BY ord", (kid,)
            ).fetchall()
            if not rows:
                continue
            page += 1
            index = 0
            for ar, en in rows:
                if not clean_ar(ar or ""):
                    continue
                if en and en.strip():
                    table[(book_id, page, index)] = en.strip()
                index += 1
    return table


def load_english_overrides(content_dir: Path = CONTENT) -> dict[tuple[str, int, int], str]:
    """Traductions anglaises du chantier (translations-en.json), clés (slug, page, index)."""
    table: dict[tuple[str, int, int], str] = {}
    for slug in DIWANS:
        path = content_dir / slug / "translations-en.json"
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        for key, value in data.items():
            page, index = key.split(":")
            if value and value.strip():
                table[(slug, int(page), int(index))] = value.strip()
    return table


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def chunk_verses(verses: list[dict[str, str]], max_chars: int = MAX_CHARS) -> list[list[dict[str, str]]]:
    """Regroupe aux frontières de versets avec recouvrement — jamais au milieu d'un vers,
    jamais en travers d'un poème (la fonction est appelée poème par poème)."""

    def length(part: list[dict[str, str]]) -> int:
        return sum(len(v["arabic"]) + len(v["french"]) for v in part)

    if length(verses) <= max_chars:
        return [verses]
    parts: list[list[dict[str, str]]] = []
    current: list[dict[str, str]] = []
    for verse in verses:
        candidate = current + [verse]
        if current and length(candidate) > max_chars:
            parts.append(current)
            current = current[-OVERLAP_VERSES:] if OVERLAP_VERSES else []
        current.append(verse)
    if current:
        if len(parts) and len(current) <= OVERLAP_VERSES:
            parts[-1].extend(v for v in current if v not in parts[-1])
        else:
            parts.append(current)
    return parts


def render_text(part: list[dict[str, str]]) -> str:
    # Français d'abord — même ordre mesuré que pour le Coran (l'embedding e5 du français
    # sépare pertinent/bruit, y compris pour des requêtes en arabe).
    french_block = " ".join(v["french"] for v in part if v["french"])
    arabic_block = " ".join(v["arabic"] for v in part)
    if french_block:
        return f"{french_block}\n\n{arabic_block}"
    return arabic_block


def build_documents(content_dir: Path = CONTENT, db_path: Path = DB) -> list[dict[str, Any]]:
    en_official = load_english_official(db_path)
    en_overrides = load_english_overrides(content_dir)
    documents: list[dict[str, Any]] = []

    works = dict(DIWANS)
    for slug, names in JSON_WORKS.items():
        works.setdefault(slug, (0, *names))
    for slug, (book_id, work_fr, work_ar, work_en) in works.items():
        folder = content_dir / slug
        if not folder.exists():
            continue
        for page_path in sorted(folder.glob("p*.json")):
            page = json.loads(page_path.read_text(encoding="utf-8"))
            poem = page["page"]
            verses: list[dict[str, str]] = []
            for index, passage in enumerate(page["passages"]):
                n = index + 1  # numérotation affichée : 1-based dans le poème
                arabic = normalize(passage.get("ar", "").replace("\n", " "))
                french = normalize(passage.get("fr", ""))
                tr = normalize(passage.get("tr", "").replace("\n", " "))
                en = en_overrides.get((slug, poem, index)) or en_official.get((book_id, poem, index), "")
                entry = {
                    "n": n,
                    "arabic": f"{arabic}{verse_marker_ar(n)}",
                    "french": f"{french} [{n}]" if french else "",
                    "tr": f"{tr} [{n}]" if tr else "",
                    "en": f"{normalize(en)} [{n}]" if en else "",
                }
                verses.append(entry)
            if not verses:
                continue
            for part in chunk_verses(verses):
                first, last = part[0]["n"], part[-1]["n"]
                span = f"{first}" if first == last else f"{first}-{last}"
                french_block = " ".join(v["french"] for v in part if v["french"])
                arabic_block = " ".join(v["arabic"] for v in part)
                tr_parts = [v["tr"] for v in part if v["tr"]]
                en_parts = [v["en"] for v in part if v["en"]]
                documents.append(
                    {
                        "id": f"diwan:{slug}:{poem}:{span}",
                        "kind": "poem",
                        "status": "published",
                        "title": (f"{work_fr} — poème {poem} · vers {span}" if book_id else
                                  f"{work_fr} — page {poem} · vers {span}"),
                        "title_ar": (f"{work_ar} — قصيدة {poem}" if book_id else
                                     f"{work_ar} — صفحة {poem}"),
                        "title_en": (f"{work_en} — poem {poem} · verses {span}" if book_id else
                                     f"{work_en} — page {poem} · verses {span}"),
                        "text": render_text(part),
                        "text_fr": french_block or None,
                        "text_ar": arabic_block,
                        "text_tr": " ".join(tr_parts) or None,
                        "text_en": " ".join(en_parts) or None,
                        "lang": "mixed",
                        "section": "bibliotheque/diwans",
                        "author": AUTHOR,
                        "work": work_fr,
                        "source_nature": "jamah",
                        "refs": [f"recueil:{slug}", f"poeme:{poem}", f"vers:{span}"],
                    }
                )
    return documents


if __name__ == "__main__":
    import sys

    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    docs = build_documents()
    total_en = sum(1 for d in docs if d.get("text_en"))
    total_fr = sum(1 for d in docs if d.get("text_fr"))
    print(f"{len(docs)} documents (chunks) — avec fr : {total_fr}, avec en : {total_en}")
    sample = docs[len(docs) // 2]
    print("exemple :", sample["id"], "|", sample["title"])
    print(sample["text"][:300])
