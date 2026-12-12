"""Migration bilingue : régénère les documents avec text_fr/text_ar/title_ar en réutilisant
les vecteurs de l'export existant (data/jamah-es-bulk-v3.jsonl.gz) — aucun recalcul d'embedding.

Sécurité : le texte combiné et le titre, seules entrées de l'embedding, doivent être
strictement identiques à l'ancienne version ; la migration refuse sinon.

Usage :
  py -m indexing.reindex_multilang            écrit data/jamah-es-bulk-v2.jsonl.gz
  py -m indexing.reindex_multilang --verify   vérifie seulement, sans écrire
"""
import gzip
import json
import sys
from pathlib import Path

from .hadith_documents import build_documents as build_hadith
from .hadith_documents import load_snapshot as load_hadith
from .quran_documents import build_documents as build_quran
from .quran_documents import load_snapshot as load_quran, load_transliteration

DATA = Path(__file__).resolve().parent.parent / "data"
SOURCE_BULK = DATA / "jamah-es-bulk-v3.jsonl.gz"
TARGET_BULK = DATA / "jamah-es-bulk-v4.jsonl.gz"
READING_DIR = Path(__file__).resolve().parents[3] / "apps" / "web" / "src" / "content" / "quran"


def load_export(path: Path) -> dict[str, dict]:
    """id → {'text':..., 'title':..., 'embedding':...} depuis l'export existant."""
    docs: dict[str, dict] = {}
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        while True:
            action = stream.readline()
            if not action:
                break
            meta = json.loads(action)["index"]
            body = json.loads(stream.readline())
            docs[meta["_id"]] = body
    return docs


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    verify_only = "--verify" in sys.argv

    tr = load_transliteration(READING_DIR)
    print(f"translittération : {len(tr)} versets")
    fresh = build_quran(load_quran(), tr) + build_hadith(load_hadith())
    old = load_export(SOURCE_BULK)
    print(f"documents régénérés : {len(fresh)} | export existant : {len(old)}")

    missing = [doc["id"] for doc in fresh if doc["id"] not in old]
    if missing:
        print(f"ERREUR : {len(missing)} identifiants absents de l'export, ex. {missing[:3]}")
        return 1

    drift = []
    for doc in fresh:
        previous = old[doc["id"]]
        if doc["text"] != previous.get("text") or doc["title"] != previous.get("title"):
            drift.append(doc["id"])
    if drift:
        print(f"ERREUR : texte/titre modifié pour {len(drift)} documents (vecteurs invalides), ex. {drift[:3]}")
        return 1
    print("intégrité : texte et titre identiques — vecteurs réutilisables")

    bilingual = sum(1 for doc in fresh if doc.get("text_fr") and doc.get("text_ar") and doc.get("title_ar"))
    print(f"documents bilingues : {bilingual}/{len(fresh)}")
    if verify_only:
        return 0

    count = 0
    with gzip.open(TARGET_BULK, "wt", encoding="utf-8") as out:
        for doc in fresh:
            body = dict(doc)
            body.pop("id", None)
            body["embedding"] = old[doc["id"]]["embedding"]
            out.write(json.dumps({"index": {"_id": doc["id"]}}, ensure_ascii=False) + "\n")
            out.write(json.dumps(body, ensure_ascii=False) + "\n")
            count += 1
    print(f"écrit : {TARGET_BULK} ({count} documents)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
