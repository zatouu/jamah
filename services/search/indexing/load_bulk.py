"""Charge un export bulk jsonl.gz dans Elasticsearch, par lots de 400 documents
(limite prudente du bulk ES — jamais l'export entier en une fois).

Conçu pour tourner DANS le conteneur search de la production (réseau docker interne,
ES sans auth) — l'indexation ne recalcule rien : les vecteurs sont ceux de l'export.

Usage (depuis le conteneur) :
  python load_bulk.py /tmp/jamah-es-bulk-v5.jsonl.gz http://elasticsearch:9200 jamah-content
"""
import gzip
import json
import sys
import urllib.request

BATCH_DOCS = 400


def post_bulk(es: str, index: str, payload: str) -> tuple[int, int]:
    req = urllib.request.Request(
        f"{es}/{index}/_bulk",
        data=payload.encode("utf-8"),
        headers={"Content-Type": "application/x-ndjson"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as response:
        result = json.loads(response.read())
    errors = sum(1 for item in result.get("items", []) if any("error" in action for action in item.values()))
    return len(result.get("items", [])), errors


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    path, es, index = sys.argv[1], sys.argv[2], sys.argv[3]
    total = errors = 0
    batch: list[str] = []
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        for line in stream:
            batch.append(line)
            if len(batch) >= BATCH_DOCS * 2:
                payload = "".join(l if l.endswith("\n") else l + "\n" for l in batch)
                done, err = post_bulk(es, index, payload)
                total += done
                errors += err
                print(f"{total} documents chargés ({errors} erreurs)", flush=True)
                batch = []
        if batch:
            payload = "".join(l if l.endswith("\n") else l + "\n" for l in batch)
            done, err = post_bulk(es, index, payload)
            total += done
            errors += err
    print(f"terminé : {total} actions ({errors} erreurs)")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
