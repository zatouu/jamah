#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Synchronise les contenus publies du CMS Directus vers l'index de recherche.

Script autonome en bibliotheque standard — il tourne dans le conteneur search
(`docker exec -i jamah-search-1 python - < sync_cms.py`) ou sur tout hote ayant
acces aux deux services. Les videos sont indexees avec leur description et, si
une transcription publiee existe, son texte — elles deviennent cherchables des
leur publication dans Directus.

Suppression sans etat local : les kinds video/page/document/poem ne sont produits
que par le CMS (coran = quran, hadiths = hadith, jawahir = passage) — les ids cms
presents dans l'index sont reconstruits par une requete terms sur Elasticsearch
et tout id absent des publies est retire.

Variables : DIRECTUS_URL, DIRECTUS_TOKEN, SEARCH_API_URL, SEARCH_INDEX_TOKEN,
"""

import json
import os
import sys
import urllib.parse
import urllib.request

DIRECTUS_URL = os.environ.get('DIRECTUS_URL', 'https://cms.sayroulabad.com').rstrip('/')
DIRECTUS_TOKEN = os.environ.get('DIRECTUS_TOKEN', '')
SEARCH_API_URL = os.environ.get('SEARCH_API_URL', 'http://localhost:8000').rstrip('/')
SEARCH_ES_URL = os.environ.get('SEARCH_ES_URL', 'http://elasticsearch:9200').rstrip('/')
SEARCH_INDEX_TOKEN = os.environ.get('SEARCH_INDEX_TOKEN', '')


def get(url, token=None):
    req = urllib.request.Request(url)
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.loads(res.read().decode('utf-8'))


def call_search(method, path, body=None):
    req = urllib.request.Request(f'{SEARCH_API_URL}{path}', method=method)
    req.add_header('Authorization', f'Bearer {SEARCH_INDEX_TOKEN}')
    data = None
    if body is not None:
        data = json.dumps(body).encode('utf-8')
        req.add_header('Content-Type', 'application/json')
    with urllib.request.urlopen(req, data=data, timeout=60) as res:
        raw = res.read().decode('utf-8')
        return json.loads(raw) if raw.strip() else {}


def cms_items(collection, fields, extra=''):
    q = urllib.parse.quote
    url = f'{DIRECTUS_URL}/items/{collection}?limit=-1&fields={q(fields)}{extra}'
    return get(url, DIRECTUS_TOKEN).get('data') or []


def video_documents():
    """Documents de recherche pour les videos publiees et publiques."""
    videos = cms_items(
        'videos',
        'id,youtube_id,title,description,language,published_at,status,availability',
        '&filter[status][_eq]=published&filter[availability][_eq]=public',
    )
    transcriptions = {}
    for t in cms_items('transcriptions', 'id,video,segments,status', '&filter[status][_eq]=published'):
        transcriptions[t.get('video')] = t.get('segments') or []

    docs = []
    for v in videos:
        segs = transcriptions.get(v['id']) or []
        fr_parts, ar_parts, en_parts, orig_parts = [], [], [], []
        for s in segs if isinstance(segs, list) else []:
            if not isinstance(s, dict):
                continue
            if s.get('fr'):
                fr_parts.append(s['fr'])
            if s.get('ar'):
                ar_parts.append(s['ar'])
            if s.get('en'):
                en_parts.append(s['en'])
            if s.get('original'):
                orig_parts.append(s['original'])
        desc = (v.get('description') or '')[:20000]
        lang = v.get('language') or 'fr'
        docs.append({
            'id': f"cms:video:{v['id']}",
            'kind': 'video',
            'status': 'published',
            'title': v.get('title') or 'Video',
            'text': ' '.join([desc] + fr_parts + en_parts + orig_parts)[:200000],
            'text_fr': ' '.join([desc] + fr_parts)[:200000] or None,
            'text_ar': ' '.join(ar_parts)[:200000] or None,
                        'lang': lang if lang in ('ar', 'fr', 'wo', 'en') else 'mixed',
            'work': 'Chaine SAYROUL ABAD',
            'author': None,
            'section': 'Mediatheque',
            'source_nature': 'jamah',
            'url': f"https://www.youtube.com/watch?v={v['youtube_id']}",
            'refs': [f"youtube:{v['youtube_id']}", f"published:{(v.get('published_at') or '')[:10]}"],
        })
    return docs


def main():
    if not DIRECTUS_TOKEN or not SEARCH_INDEX_TOKEN:
        sys.exit('ERREUR : DIRECTUS_TOKEN et SEARCH_INDEX_TOKEN requis')

    docs = video_documents()
    wanted = {d['id'] for d in docs}

    # ids cms deja indexes : kinds exclusifs au CMS, sans _source — le prefixe
    # sur _id est refuse par ES, d'ou la reconstruction par kind.
    body = json.dumps({
        'query': {'terms': {'kind': ['video', 'page', 'document', 'poem']}},
        'size': 10000,
        '_source': False,
    }).encode('utf-8')
    req = urllib.request.Request(f'{SEARCH_ES_URL}/jamah-content/_search', data=body, headers={'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as res:
        existing = json.loads(res.read().decode('utf-8'))
    known = {h['_id'] for h in existing['hits']['hits']}

    posted = 0
    for d in docs:
        call_search('POST', '/v1/documents', [d])
        posted += 1

    deleted = 0
    for stale in sorted(known - wanted):
        try:
            call_search('DELETE', f"/v1/documents/{urllib.parse.quote(stale, safe='')}")
            deleted += 1
        except Exception as exc:
            print(f'suppression impossible {stale} : {exc}', file=sys.stderr)

    print(f'cms sync : {posted} indexes, {deleted} retires, {len(wanted)} publies au total')


if __name__ == '__main__':
    main()
