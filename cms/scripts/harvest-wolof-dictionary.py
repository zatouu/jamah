"""Récolte ponctuelle du dictionnaire jangileen.kalam-alami.net (911 mots wolof,
orthographe officielle + gloses françaises) vers wolof-dictionary.json.

Usage interne uniquement : validation de la boucle d'apprentissage (une forme présente
n'est jamais une erreur machine) et amorçage de l'initial_prompt whisper. Pas de
republication — le site reste la référence à consulter. Récolte respectueuse :
26 requêtes espacées, une seule passe.
"""
import json
import re
import sys
import time
import urllib.request

BASE = "https://jangileen.kalam-alami.net/dictionary/browse/{}"
LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
OUT = "cms/scripts/wolof-dictionary.json"

# entrée = [mot-fr](lien-fr) pos. [mot-wo](lien-wo) — paires fr/wo séquentielles dans le HTML
LINK_RE = re.compile(r'href="/dictionary/word/(fr|wo)/([^"]+)"')


def harvest() -> dict[str, list[dict]]:
    entries: list[dict] = []
    seen_wo: set[str] = set()
    for letter in LETTERS:
        url = BASE.format(letter)
        try:
            html = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "jamah-research/1.0"}), timeout=30).read().decode("utf-8")
        except Exception as exc:
            print(f"{letter}: erreur {exc}", file=sys.stderr)
            continue
        links = LINK_RE.findall(html)
        # les liens alternent fr puis wo ; on associe chaque wo au fr qui précède
        current_fr = None
        count = 0
        for kind, word in links:
            if kind == "fr":
                current_fr = urllib.parse.unquote(word)
            elif current_fr is not None:
                wo = urllib.parse.unquote(word)
                key = wo.lower()
                if key not in seen_wo:
                    seen_wo.add(key)
                    entries.append({"wo": wo, "fr": current_fr})
                    count += 1
        print(f"{letter}: {count} formes")
        time.sleep(1.5)
    return {"source": "jangileen.kalam-alami.net", "usage": "validation interne transcription — pas de republication", "entries": entries}


import urllib.parse

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    data = harvest()
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print(f"total: {len(data['entries'])} formes wolof -> {OUT}")
