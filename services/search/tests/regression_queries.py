"""Batterie de régression de la recherche : requêtes réelles → passages attendus.

Chaque cas valide qu'un passage canonique apparaît dans les N premiers résultats.
Les attentes sont volontairement souples (présence dans le top N, pas position exacte) :
le classement fin peut évoluer sans être une régression. À enrichir avec les requêtes
réelles des utilisateurs — c'est la validation éditoriale qui fait foi.

Usage :
  py tests/regression_queries.py [--api http://localhost:8000] [--verbose]
  py tests/regression_queries.py --api https://production-interne (via conteneur)
"""
import argparse
import json
import sys
import urllib.parse
import urllib.request

# (requête, kind ou None, passages attendus dans le top N, N, commentaire)
CASES = [
    # Conceptuels français — validation éditoriale initiale
    ("comment bien traiter ses parents", "quran", ["quran:29:7-9", "quran:17:23-27", "quran:31:14-16"], 5, "trio canonique des parents"),
    ("la création de l'homme", "quran", ["quran:32:7-11", "quran:15:26-35"], 6, "récits de la création"),
    ("miséricorde divine", "quran", ["quran:"], 3, "le Coran doit répondre avant tout"),
    # Diversité de corpus — le Coran ne doit pas être invisible derrière les hadiths
    ("résurrection", None, ["quran:"], 4, "diversité : au moins un passage coranique visible"),
    ("jeûne", None, ["hadith:", "quran:2:184-185"], 8, "les deux corpus répondent du jeûne"),
    # Translittération — le public réel cherche phonétiquement
    ("salat", "quran", ["quran:"], 4, "prière en translittération"),
    ("zakat", "quran", ["quran:41:7-8", "quran:2:"], 5, "aumône en translittération"),
    # Arabe vocalisé et non vocalisé
    ("بسم الله الرحمن الرحيم", "quran", ["quran:1:1-7"], 2, "bismillah exacte"),
    ("رحمة", None, ["quran:", "hadith:"], 6, "misericorde en arabe, les deux corpus"),
    # Lexical précis
    ("Ramadan", None, ["quran:2:185-186"], 6, "le mois de Ramadan"),
    # Diwans — le corpus poétique doit répondre, pas seulement les textes canoniques
    ("Paris", "poem", ["diwan:diwan6-manasik:24:"], 3, "le fameux poème de Paris du dîwân 6"),
    ("Nixon", None, ["diwan:sayr-al-qalb:14:"], 3, "référence d'époque, aucun autre corpus ne la contient"),
    ("Canton Pékin", "poem", ["diwan:sayr-al-qalb:3:"], 3, "le poème du tour du monde"),
    ("mutayyaman", "poem", ["diwan:diwan1-taysir:1:"], 2, "premier vers du dîwân 1, en translittération"),
    ("la guérison des maladies", "poem", ["diwan:diwan5-shifa:"], 5, "sémantique fr : le dîwân de la guérison"),
    ("praise of the Prophet", "poem", ["diwan:diwan1-taysir:", "diwan:diwan2-iksir:", "diwan:diwan3-salwat:"], 4, "anglais officiel des dîwâns 1-3"),
]


def search(api: str, query: str, kind: str | None, limit: int) -> list[str]:
    params = {"q": query, "limit": limit}
    if kind:
        params["kind"] = kind
    url = f"{api}/v1/search?{urllib.parse.urlencode(params)}"
    try:
        data = json.loads(urllib.request.urlopen(url, timeout=30).read())
        return [hit["id"] for hit in data.get("hits", [])]
    except Exception as exc:
        print(f"  ERREUR requête: {exc}")
        return []


def matches(expected: str, ids: list[str]) -> bool:
    return any(hit_id == expected or (expected.endswith(":") and hit_id.startswith(expected)) for hit_id in ids)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://localhost:8000")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()

    passed = failed = 0
    for query, kind, expected_list, top_n, comment in CASES:
        ids = search(args.api, query, kind, top_n)
        ok = all(matches(expected, ids) for expected in expected_list)
        status = "OK " if ok else "ÉCHEC"
        if ok:
            passed += 1
        else:
            failed += 1
        print(f"[{status}] «{query}» — {comment}")
        if not ok or args.verbose:
            print(f"       attendu: {expected_list} | obtenu: {ids[:top_n]}")
    print(f"\n{passed}/{passed + failed} cas réussis")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
