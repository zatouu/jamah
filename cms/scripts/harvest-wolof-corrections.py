# -*- coding: utf-8 -*-
"""Récolte des corrections humaines — boucle d'apprentissage transcription wolof.

Compare pour chaque transcription relue le texte machine (clé 'machine' du segment,
inaltérable) au texte corrigé (clé 'original', éditée dans le CMS), aligne mot à mot
et compte les paires machine -> correction récurrentes. Les propositions sont à
VALIDATION HUMAINE avant ajout dans wolof-lexicon.json — jamais de mot courant
valide en clef (le lexique s'applique par frontières de mots à toute transcription future).

Pour les transcriptions anciennes sans clé 'machine', on peut pointer un checkpoint
local jsonl (--chk) qui fait office de source machine.

Usage :
  python harvest-wolof-corrections.py <transcription_id> [--chk chk-vid-s0.jsonl chk-vid-s1.jsonl ...]
Sortie : tableau des paires par fréquence + proposition de lexique (clés >= 2 occurrences).
"""
import sys, os, json, re, unicodedata, urllib.request, urllib.parse
from collections import Counter

BASE = os.environ.get('DIRECTUS_URL', 'https://cms.sayroulabad.com').rstrip('/')
TOKEN = os.environ.get('DIRECTUS_TOKEN', '')

def api(path):
    req = urllib.request.Request(BASE + path,
        headers={'Authorization': f'Bearer {TOKEN}', 'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(req, timeout=60))

def norm_tok(w):
    return unicodedata.normalize('NFC', w.lower().strip('.,;:!?()«»"'\u2019))

def aligner(machine_txt, corrige_txt):
    """Levenshtein mot à mot avec traceback — paires (machine, corrigé)."""
    r, h = machine_txt.split(), corrige_txt.split()
    n, m = len(r), len(h)
    D = [[0]*(m+1) for _ in range(n+1)]
    for i in range(n+1): D[i][0] = i
    for j in range(m+1): D[0][j] = j
    for i in range(1, n+1):
        for j in range(1, m+1):
            D[i][j] = min(D[i-1][j]+1, D[i][j-1]+1, D[i-1][j-1] + (0 if norm_tok(r[i-1]) == norm_tok(h[j-1]) else 1))
    paires = []
    i, j = n, m
    while i > 0 and j > 0:
        if norm_tok(r[i-1]) == norm_tok(h[j-1]):
            i, j = i-1, j-1
        elif D[i-1][j-1] <= D[i-1][j] and D[i-1][j-1] <= D[i][j-1]:
            paires.append((r[i-1], h[j-1]))
            i, j = i-1, j-1
        elif D[i][j-1] < D[i-1][j]:
            j -= 1
        else:
            i -= 1
    return paires

def recolter(transcription_id, chks=None):
    d = api(f'/items/transcriptions/{transcription_id}?fields=segments')['data']
    segs = d.get('segments') or []
    machine_chk = {}
    if chks:
        for f in chks:
            for ligne in open(f, encoding='utf-8'):
                if ligne.strip():
                    m = json.loads(ligne)
                    machine_chk[round(m['start'], 1)] = m['text']
    subs = Counter()
    exemples = {}
    nb_relus = 0
    for s in segs:
        mach = s.get('machine') or machine_chk.get(round(s.get('start', -1), 1))
        corr = s.get('original') or ''
        if not mach or mach.strip() == corr.strip():
            continue
        nb_relus += 1
        for mw, cw in aligner(mach, corr):
            if mw and cw and norm_tok(mw) != norm_tok(cw):
                cle = (norm_tok(mw), cw)
                subs[cle] += 1
                exemples.setdefault(cle, round(s.get('start', 0)/60, 1))
    return subs, exemples, nb_relus

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        print(__doc__); return 1
    chks = []
    if '--chk' in sys.argv:
        i = sys.argv.index('--chk')
        chks = [a for a in sys.argv[i+1:] if a.endswith('.jsonl')]
    subs, exemples, nb = recolter(int(args[0]), chks or None)
    print(f'{nb} segments relus — paires machine -> correction par fréquence :')
    print()
    for (mach, corr), n in subs.most_common(40):
        print(f'{n}x  «{mach}» -> «{corr}»   (ex. minute {exemples[(mach, corr)]})')
    print()
    recurents = {m: c for (m, c), n in subs.items() if n >= 2}
    print('proposition de lexique (>= 2 occurrences) — VALIDATION HUMAINE REQUISE :')
    print(json.dumps(recurents, ensure_ascii=False, indent=1))
    return 0

if __name__ == '__main__':
    sys.exit(main())
