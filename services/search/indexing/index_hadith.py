"""Indexe les hadiths du Hadiths dans le Search Service via son API (POST /v1/documents).

Prérequis : stack locale démarrée (elasticsearch + search) et SEARCH_INDEX_TOKEN défini.

Usage :
  py -m indexing.index_hadith --token <SEARCH_INDEX_TOKEN> [--api http://localhost:8000] [--dry-run]
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request

from .hadith_documents import build_documents, load_snapshot

BATCH = 20  # e5-large sur CPU : ~1-2 s par passage long, petits lots pour rester sous le timeout


def post(api: str, path: str, token: str, payload) -> dict:
    body = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        f"{api}{path}",
        data=body,
        method="POST",
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
    )
    with urllib.request.urlopen(request, timeout=600) as response:
        return json.loads(response.read().decode("utf-8"))


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://localhost:8000")
    parser.add_argument("--token", default=os.environ.get("SEARCH_INDEX_TOKEN", ""))
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    if not args.token and not args.dry_run:
        print("erreur : --token ou SEARCH_INDEX_TOKEN requis", file=sys.stderr)
        return 2

    documents = build_documents(load_snapshot())
    print(f"{len(documents)} hadiths à indexer (dry-run={args.dry_run})")
    if args.dry_run:
        sample = documents[len(documents) // 2]
        print("exemple :", sample["id"], "|", sample["title"])
        print(sample["text"][:400])
        return 0

    created = post(args.api, "/v1/admin/setup", args.token, {})
    print("index créé :" if created.get("created") else "index existant", created)

    indexed = errors = 0
    for start in range(0, len(documents), BATCH):
        batch = documents[start : start + BATCH]
        report = post(args.api, "/v1/documents", args.token, batch)
        indexed += report["indexed"]
        errors += report["errors"]
        print(f"  {start + len(batch)}/{len(documents)} — indexés {indexed}, erreurs {errors}")
        if report["errors"]:
            print("erreurs bulk détectées, arrêt", file=sys.stderr)
            return 1
    print(f"terminé : {indexed} hadiths indexés, {errors} erreurs")
    return 0 if errors == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
