"""Construit l'export bulk v5 : v4 existant (vecteurs réutilisés) + documents diwans
avec vecteurs calculés localement (fastembed, même modèle que la production).

Sécurité : le modèle d'embedding DOIT être identique à celui de la production
(intfloat/multilingual-e5-large) — les vecteurs sont dans le même espace, sinon
la recherche sémantique mélange des espaces incompatibles.

L'entrée de l'embedding reproduit exactement le chemin du moteur :
f"{title}\n{text[:4000]}" avec le préfixe document e5 ("passage: ").

Usage :
  py -m indexing.build_bulk_v5            écrit data/jamah-es-bulk-v5.jsonl.gz
  py -m indexing.build_bulk_v5 --verify   construit sans calculer les vecteurs (contrôle)
"""
import gzip
import hashlib
import json
import sys
from pathlib import Path

from .diwan_documents import build_documents

DATA = Path(__file__).resolve().parent.parent / "data"
SOURCE_BULK = DATA / "jamah-es-bulk-v4.jsonl.gz"
TARGET_BULK = DATA / "jamah-es-bulk-v5.jsonl.gz"
MODEL = "intfloat/multilingual-e5-large"

BATCH = 16


def load_export(path: Path) -> dict[str, dict]:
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


def embedding_input(title: str, text: str) -> str:
    """Reproduit exactement l'entrée du moteur : prefixe e5 + titre + texte tronqué."""
    return f"passage: {title}\n{text[:4000]}"


def input_hash(title: str, text: str) -> str:
    return hashlib.sha256(embedding_input(title, text).encode("utf-8")).hexdigest()


def load_vector_cache(path: Path) -> dict[str, list[float]]:
    """Indexe les vecteurs d'un bulk précédent par hash de leur entrée d'embedding.

    Permet de ne recalculer que les chunks dont le texte a changé (ex. ajout de
    l'anglais) — un build incrémental passe de ~50 min à quelques minutes.
    """
    cache: dict[str, list[float]] = {}
    if not path.exists():
        return cache
    for body in load_export(path).values():
        vector = body.get("embedding")
        title = body.get("title")
        text = body.get("text")
        if vector and title is not None and text:
            cache[input_hash(title, text)] = vector
    return cache


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    verify_only = "--verify" in sys.argv

    old = load_export(SOURCE_BULK)
    print(f"export v4 : {len(old)} documents")

    fresh = build_documents()
    print(f"documents diwans : {len(fresh)}")

    collisions = [d["id"] for d in fresh if d["id"] in old]
    if collisions:
        print(f"ERREUR : {len(collisions)} identifiants en collision avec l'existant, ex. {collisions[:3]}")
        return 1

    if verify_only:
        sample = fresh[0]
        print("échantillon :", sample["id"], "|", sample["title"])
        print("entrée embedding :", f"{sample['title']}\n{sample['text'][:4000]}"[:200])
        return 0

    cache = load_vector_cache(TARGET_BULK)
    vectors: dict[str, list[float]] = {}
    missing: list[dict] = []
    for doc in fresh:
        cached = cache.get(input_hash(doc["title"], doc["text"]))
        if cached is not None:
            vectors[doc["id"]] = cached
        else:
            missing.append(doc)
    print(f"vecteurs réutilisés : {len(vectors)} — à calculer : {len(missing)}")

    if missing:
        from fastembed import TextEmbedding

        print(f"chargement du modèle {MODEL}…")
        model = TextEmbedding(model_name=MODEL)
        print("modèle chargé, calcul des vecteurs")

        for start in range(0, len(missing), BATCH):
            batch = missing[start : start + BATCH]
            inputs = [embedding_input(d["title"], d["text"]) for d in batch]
            for doc, vector in zip(batch, model.embed(inputs), strict=True):
                vectors[doc["id"]] = vector.tolist()
            print(f"  {min(start + BATCH, len(missing))}/{len(missing)}")

    dims = len(next(iter(vectors.values())))
    print(f"vecteurs calculés : {len(missing)} (dims {dims})")

    count = 0
    with gzip.open(TARGET_BULK, "wt", encoding="utf-8") as out:
        for doc_id, body in old.items():
            out.write(json.dumps({"index": {"_id": doc_id}}, ensure_ascii=False) + "\n")
            out.write(json.dumps(body, ensure_ascii=False) + "\n")
            count += 1
        for doc in fresh:
            body = {k: v for k, v in doc.items() if k != "id" and v is not None}
            body["embedding"] = vectors[doc["id"]]
            out.write(json.dumps({"index": {"_id": doc["id"]}}, ensure_ascii=False) + "\n")
            out.write(json.dumps(body, ensure_ascii=False) + "\n")
            count += 1
    print(f"écrit : {TARGET_BULK} ({count} documents)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
