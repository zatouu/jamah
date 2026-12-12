"""Transformation de l'instantané Coran (data/quran-v1.json) en documents d'indexation.

Design retenu — passages continus et fluides, pas versets isolés :
- l'unité de base est le rukūʿ, division traditionnelle du Coran en passages
  thématiques complets (556 unités, non inventée, documentée) ;
- les passages de plus de MAX_CHARS sont subdivisés aux frontières de versets,
  avec un verset de recouvrement entre parties consécutives pour préserver le fil
  du texte — jamais de coupure au milieu d'un verset ;
- le texte est continu : les numéros de versets sont en incrustation discrète
  (chiffres arabes orientaux entre ornements pour l'arabe, [n] pour le français)
  afin de garder la citation exacte sans fragmenter la lecture ;
- la bismillah collée au premier verset des sourates (artefact de l'édition
  AlQuran Cloud, absente de la traduction) est retirée pour aligner les langues ;
  le texte brut reste fidèle dans l'instantané. La bismillah du verset 1:1, qui
  en est le verset même, est conservée ;
- `lang: mixed` car chaque document contient l'arabe et le français ;
- `url` laissée vide tant que les pages de lecture n'existent pas.
"""

import json
import re
from pathlib import Path
from typing import Any

SNAPSHOT = Path(__file__).resolve().parent.parent / "data" / "quran-v1.json"
FORMAT = "jamah-quran-snapshot-v1"

FEFF = chr(0xFEFF)
ORNATE_OPEN = chr(0xFD3E)  # ornament avant le numéro de verset en arabe
ORNATE_CLOSE = chr(0xFD3F)
EASTERN_ZERO = 0x0660

# arabe + français combinés ; au-delà on subdivise. 3500 = compromis mesuré sur le corpus réel :
# 71 % des rukus restent entiers, duplication x1,04, couverture correcte du budget de tokens sémantique.
MAX_CHARS = 1600  # le modèle e5 ne lit que ~512 tokens (~1800 car. fr) : au-delà, embedding dilué = bruit (mesuré)
OVERLAP_VERSES = 1


def load_snapshot(path: Path = SNAPSHOT) -> dict[str, Any]:
    document = json.loads(path.read_text(encoding="utf-8"))
    if document.get("format") != FORMAT:
        raise ValueError(f"format d'instantané inattendu : {document.get('format')}")
    return document


def eastern_digits(number: int) -> str:
    return "".join(chr(EASTERN_ZERO + int(digit)) for digit in str(number))


def arabic_verse_marker(number: int) -> str:
    return f" {ORNATE_OPEN}{eastern_digits(number)}{ORNATE_CLOSE}"


_TASHKEEL = re.compile(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]")
_BISMILLAH_WORDS = ["بسم", "الله", "الرحمن", "الرحيم"]
_ALIF_VARIANTS = str.maketrans({"ٱ": "ا", "أ": "ا", "إ": "ا", "آ": "ا"})


def _fold_arabic(text: str) -> str:
    """Repli pour comparaison : sans diacritiques ni tatwīl, alifs unifiés (la vocalisation
    de la bismillah collée varie selon les sourates dans la source — shadda sur le bâ en 97)."""
    return _TASHKEEL.sub("", text.replace("ـ", "")).translate(_ALIF_VARIANTS)


def strip_leading_bismillah(arabic: str, bismillah: str, surah: int, ayah: int) -> str:
    """Retire la bismillah préfixée au verset 1 des sourates 2..114 (sauf 1:1 qui en est le verset).
    Détection sur les 4 premiers mots après repli, robuste aux variantes de vocalisation."""
    text = arabic.lstrip(FEFF)
    if surah == 1 or ayah != 1:
        return text
    tokens = text.split()
    if len(tokens) > 4 and [_fold_arabic(token) for token in tokens[:4]] == _BISMILLAH_WORDS:
        return " ".join(tokens[4:])
    return text


def clean_verse_texts(verses: list[dict[str, Any]], bismillah: str) -> list[dict[str, str]]:
    """Textes continus par verset : arabe avec marqueur orné, français avec [n]."""
    cleaned = []
    for verse in verses:
        arabic = strip_leading_bismillah(verse["arabic"], bismillah, verse["surah"], verse["ayah"])
        arabic = re.sub(r"\s+", " ", arabic).strip()
        french = re.sub(r"\s+", " ", verse["french"]).strip()
        english = re.sub(r"\s+", " ", verse.get("english", "")).strip()
        entry = {
            "ayah": verse["ayah"],
            "arabic": f"{arabic}{arabic_verse_marker(verse['ayah'])}",
            "french": f"{french} [{verse['ayah']}]",
        }
        if english:
            entry["english"] = f"{english} [{verse['ayah']}]"
        if verse.get("tr"):
            entry["tr"] = f"{verse['tr']} [{verse['ayah']}]"
        cleaned.append(entry)
    return cleaned


def passage_length(verses: list[dict[str, str]]) -> int:
    return sum(len(v["arabic"]) + len(v["french"]) for v in verses)


def split_passage(verses: list[dict[str, str]], max_chars: int = MAX_CHARS) -> list[list[dict[str, str]]]:
    """Subdivise aux frontières de versets avec recouvrement d'un verset si le passage est long."""
    if passage_length(verses) <= max_chars:
        return [verses]
    parts: list[list[dict[str, str]]] = []
    current: list[dict[str, str]] = []
    for verse in verses:
        candidate = current + [verse]
        if current and passage_length(candidate) > max_chars:
            parts.append(current)
            current = current[-OVERLAP_VERSES:] if OVERLAP_VERSES else []
        current.append(verse)
    if current:
        if len(parts) and len(current) <= OVERLAP_VERSES:
            parts[-1].extend(v for v in current if v not in parts[-1])
        else:
            parts.append(current)
    return parts


def group_by_ruku(verses: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    groups: dict[int, list[dict[str, Any]]] = {}
    for verse in verses:
        groups.setdefault(verse["ruku"], []).append(verse)
    return [groups[key] for key in sorted(groups)]


def render_text(part: list[dict[str, str]]) -> str:
    # Français d'abord : mesuré sur le corpus réel, le modèle sémantique (MiniLM) représente mal
    # l'écriture arabe et celle-ci consomme tout son budget de tokens — l'embedding du français
    # sépare bien pertinent/bruit (+0,37 vs +0,13), y compris pour des requêtes en arabe (0,29).
    # La recherche mot à mot, elle, analyse les deux blocs indifféremment.
    french_block = " ".join(v["french"] for v in part)
    arabic_block = " ".join(v["arabic"] for v in part)
    return f"{french_block}\n\n{arabic_block}"


def part_to_document(part: list[dict[str, str]], sample: dict[str, Any]) -> dict[str, Any]:
    first, last = part[0]["ayah"], part[-1]["ayah"]
    surah = sample["surah"]
    span = f"{surah}:{first}" if first == last else f"{surah}:{first}-{last}"
    refs = [f"sourate:{surah}", f"versets:{span}"]
    if sample.get("ruku"):
        refs.append(f"ruku:{sample['ruku']}")
    if sample.get("juz"):
        refs.append(f"juz:{sample['juz']}")
    if sample.get("revelationType"):
        refs.append(f"revelation:{sample['revelationType'].lower()}")
    french_block = " ".join(v["french"] for v in part)
    arabic_block = " ".join(v["arabic"] for v in part)
    tr_parts = [v["tr"] for v in part if v.get("tr")]
    en_parts = [v["english"] for v in part if v.get("english")]
    return {
        "id": f"quran:{span}",
        "kind": "quran",
        "status": "published",
        "title": f"Coran {span} — {sample['surahNameFr'] or sample['surahNameEn']}",
        "title_ar": f"{sample['surahNameAr']} {span}",
        "title_en": f"Quran {span} — {sample['surahNameEn']}",
        "text": render_text(part),
        "text_fr": french_block,
        "text_ar": arabic_block,
        "text_tr": " ".join(tr_parts) if len(tr_parts) == len(part) else None,
        "text_en": " ".join(en_parts) if len(en_parts) == len(part) else None,
        "lang": "mixed",
        "section": "islam/coran",
        "work": "Coran",
        "source_nature": "documented",
        "refs": refs,
    }


def load_transliteration(reading_dir: Path) -> dict[tuple[int, int], str]:
    """Translittération par verset depuis les données de lecture du site (surah-N.json)."""
    table: dict[tuple[int, int], str] = {}
    for path in sorted(reading_dir.glob("surah-*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        for verse in data["verses"]:
            table[(data["surah"], int(verse["n"]))] = verse["tr"].strip()
    return table


def build_documents(snapshot: dict[str, Any], transliteration: dict[tuple[int, int], str] | None = None) -> list[dict[str, Any]]:
    verses = snapshot["verses"]
    first = next(v for v in verses if v["surah"] == 1 and v["ayah"] == 1)
    bismillah = first["arabic"].lstrip(FEFF).strip()

    if transliteration:
        for verse in verses:
            key = (verse["surah"], verse["ayah"])
            if key in transliteration:
                verse["tr"] = transliteration[key]

    documents = []
    for ruku_verses in group_by_ruku(verses):
        cleaned = clean_verse_texts(ruku_verses, bismillah)
        for part in split_passage(cleaned):
            documents.append(part_to_document(part, ruku_verses[0]))
    ids = [doc["id"] for doc in documents]
    if len(ids) != len(set(ids)):
        raise ValueError("identifiants de passages dupliqués")
    return documents
