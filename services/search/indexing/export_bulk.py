"""Exporte l'index Elasticsearch local complet (textes + vecteurs) en bulk NDJSON gzippé.

La production charge cet export : aucun recalcul d'embeddings sur la VM.
Usage : py -m indexing.export_bulk [--api http://localhost:9200]
"""
import gzip
import json
import sys
import urllib.request
from pathlib import Path

OUT = Path(__file__).parent.parent / "data" / "jamah-es-bulk.jsonl.gz"


def post(url: str, payload: dict) -> dict:
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"}, method="POST")
    return json.loads(urllib.request.urlopen(req, timeout=60).read())


def main() -> int:
    api = sys.argv[sys.argv.index("--api") + 1] if "--api" in sys.argv else "http://localhost:9200"
    resp = post(f"{api}/jamah-content/_search?scroll=5m", {"size": 200, "query": {"match_all": {}}})
    scroll_id, total = resp["_scroll_id"], resp["hits"]["total"]["value"]
    hits = list(resp["hits"]["hits"])
    while len(hits) < total:
        resp = post(f"{api}/_search/scroll", {"scroll": "5m", "scroll_id": scroll_id})
        scroll_id = resp["_scroll_id"]
        batch = resp["hits"]["hits"]
        if not batch:
            break
        hits.extend(batch)
    with gzip.open(OUT, "wt", encoding="utf-8") as out:
        for hit in hits:
            out.write(json.dumps({"index": {"_index": "jamah-content", "_id": hit["_id"]}}) + "\n")
            out.write(json.dumps(hit["_source"], ensure_ascii=False) + "\n")
    print(f"exporté: {len(hits)}/{total} → {OUT} ({OUT.stat().st_size // 1024 // 1024} Mo)")
    return 0 if len(hits) == total else 1


if __name__ == "__main__":
    sys.exit(main())
