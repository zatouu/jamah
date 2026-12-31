# -*- coding: utf-8 -*-
"""Transcription wolof Kiriku V2 d'une video YouTube -> brouillon dans Directus.

Modele : AIHubSN/M-Kiriku-ASR-V2 (whisper-large-v3 + LoRA, ct2 int8) — choisi par
arbitrage utilisateur du 31/12/2026 : vocabulaire religieux arabe nettement plus
fidele que le small. Deux exigences du verdict, implementees ici :
  1. CHUNKING : le modele n'est fiable que sur clips <= 30 s (sa limite d'entrainement)
     — decoupage par VAD silero en tranches de 8-22 s calees sur les pauses,
     chaque tranche transcrite independamment, sans timestamps internes.
  2. NORMALISATION PULAAR : le modele laisse fuir des caracteres pulaar
     (ɓ/ɗ/ƴ) — remplaces par leurs correspondants wolof (b/d/y).

Le lexique partage wolof-lexicon.json (boucle d'apprentissage des relectures)
s'applique ensuite, comme dans transcribe-wolof.py.

Checkpointing : chaque tranche est ecrite dans <work>/chk-<vid>.jsonl des sa
production — toute interruption reprend ou elle en etait (lecon des incidents
du pipeline coranique).

Environnement : identique a transcribe-wolof.py + WOLOF_KIRIKU_DIR (defaut:
D:/jamah-site/data/kiriku-test/kiriku-v2-ct2-int8 sur la machine de transcription).

Usage : python transcribe-kiriku.py <youtube_id> [autre_id ...]
"""
import sys, os, json, time, subprocess, urllib.request, urllib.parse
import numpy as np

BASE = os.environ.get('DIRECTUS_URL', 'https://cms.sayroulabad.com').rstrip('/')
TOKEN = os.environ.get('DIRECTUS_TOKEN', '')
KIRIKU_DIR = os.environ.get('WOLOF_KIRIKU_DIR', 'D:/jamah-site/data/kiriku-test/kiriku-v2-ct2-int8')
WORK = os.environ.get('WOLOF_WORK', 'D:/jamah-site/data/wolof-worker/cache')

CIBLE, CAP = 16.0, 27.0   # secondes — visée et borne dure des tranches

def api(path, method='GET', body=None):
    req = urllib.request.Request(BASE + path, method=method,
        headers={'Authorization': f'Bearer {TOKEN}', 'Content-Type': 'application/json'})
    if body is not None:
        req.data = json.dumps(body).encode('utf-8')
    return json.load(urllib.request.urlopen(req, timeout=60))

def decode(path):
    import av
    container = av.open(path)
    stream = container.streams.audio[0]
    resampler = av.audio.resampler.AudioResampler(format='s16', layout='mono', rate=16000)
    parts = []
    for frame in container.decode(stream):
        for rframe in resampler.resample(frame):
            parts.append(rframe.to_ndarray().reshape(-1).astype(np.float32) / 32768.0)
    return np.concatenate(parts)

def charger_lexique():
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wolof-lexicon.json')
    if not os.path.exists(path):
        return {}
    import re
    lex = json.load(open(path, encoding='utf-8'))
    return {re.compile(r'(?<![\wàâéèëîñŋû])' + re.escape(k) + r'(?![\wàâéèëîñŋû])', re.IGNORECASE): v for k, v in lex.items()}

def appliquer_lexique(texte, lexique):
    for motif, correction in lexique.items():
        def rempl(m, c=correction):
            return c if m.group(0).islower() else (c.upper() if m.group(0).isupper() else c.capitalize())
        texte = motif.sub(rempl, texte)
    return texte

PULAAR = str.maketrans({'ɓ': 'b', 'ɗ': 'd', 'ƴ': 'y', 'Ɓ': 'B', 'Ɗ': 'D', 'Ƴ': 'Y'})

def normaliser(texte):
    return ' '.join(texte.translate(PULAAR).split())

def decouper(audio):
    """Grille de couverture COMPLETE avec points de coupe sur les pauses.

    Lecons du test comparatif (31/12/2026) : kiriku est robuste au non-parole
    (sortie vide ou minimale, zero hallucination sur la musique) mais le VAD
    silero se trompe dans les deux sens sur audio bruite (parole reelle ratee
    sous l'ambiance, musique classee parole). Donc : aucune portion d'audio
    n'est jamais saute ; on coupe a la pause la plus longue dans la fenetre
    [t+8, t+CAP] quand elle existe, coupe franche a CAP sinon."""
    from faster_whisper.vad import get_speech_timestamps, VadOptions
    opts = VadOptions(min_silence_duration_ms=400, speech_pad_ms=100)
    ts = get_speech_timestamps(audio, opts)
    fin_audio = len(audio) / 16000.0
    # pauses = intervalles entre zones de parole detectees
    pauses = []
    for a, b in zip(ts, ts[1:]):
        deb, fin = a['end'] / 16000.0, b['start'] / 16000.0
        if fin - deb >= 0.35:
            pauses.append((deb, fin))
    tranches = []
    t = 0.0
    while t < fin_audio - 0.5:
        borne_min, borne_max = t + 8.0, min(t + CAP, fin_audio)
        candidats = [(d, f) for d, f in pauses if d >= borne_min and f <= borne_max]
        if candidats and borne_max - t > CAP - 0.5:
            # coupe au milieu de la pause la plus longue de la fenetre
            d, f = max(candidats, key=lambda p: p[1] - p[0])
            coupe = (d + f) / 2
        else:
            coupe = borne_max
        tranches.append((t, min(coupe, fin_audio)))
        t = coupe
    return tranches

def telecharger(vid):
    audio_path = os.path.join(WORK, f'aud-{vid}.webm')
    if os.path.exists(audio_path):
        return audio_path
    os.makedirs(WORK, exist_ok=True)
    clients = os.environ.get('YTDLP_CLIENTS', 'tv_embedded,android,web').split(',')
    err = None
    for client in clients:
        r = subprocess.run(['yt-dlp', '-f', 'bestaudio', '--no-progress',
            '--extractor-args', f'youtube:player_client={client.strip()}',
            '-o', os.path.join(WORK, f'aud-{vid}.%(ext)s'),
            f'https://www.youtube.com/watch?v={vid}'], capture_output=True, text=True)
        if r.returncode == 0 and os.path.exists(audio_path):
            return audio_path
        # l'extension reelle depend du format — bestaudio est souvent .webm mais pas toujours
        import glob
        trouves = glob.glob(os.path.join(WORK, f'aud-{vid}.*'))
        if r.returncode == 0 and trouves:
            return trouves[0]
        err = (r.stderr or '')[-300:] or 'echec inconnu'
        print(f'    client {client.strip()} refuse: {err[:120]}', flush=True)
    raise RuntimeError(f'yt-dlp echoue sur tous les clients: {err}')

def charger_checkpoint(vid):
    f = os.path.join(WORK, f'chk-{vid}.jsonl')
    fait = {}
    if os.path.exists(f):
        for ligne in open(f, encoding='utf-8'):
            ligne = ligne.strip()
            if ligne:
                d = json.loads(ligne)
                fait[d['i']] = d
    return fait

def transcrit_tranche(model, audio, deb, fin):
    span = audio[int(deb * 16000):int(fin * 16000)]
    sg, _info = model.transcribe(span, beam_size=5, vad_filter=False, language='sn', without_timestamps=True)
    return normaliser(' '.join(s.text.strip() for s in sg))

def process(model, vid, shard=None):
    print(f'--- {vid} (kiriku{f" shard {shard}" if shard else ""})', flush=True)
    flt = urllib.parse.quote(json.dumps({'youtube_id': {'_eq': vid}}))
    vids = api(f'/items/videos?limit=1&fields=id&filter={flt}')['data']
    if not vids:
        print('    video absente de Directus, ignoree'); return False
    video_id = vids[0]['id']
    flt2 = urllib.parse.quote(json.dumps({'video': {'_eq': video_id}}))
    existing = api(f'/items/transcriptions?limit=1&fields=id,status&filter={flt2}')['data']
    if existing and existing[0].get('status') == 'published':
        print('    transcription publiee, jamais remplacee'); return True
    audio_path = telecharger(vid)
    audio = decode(audio_path)
    duree = len(audio) / 16000
    print(f'    {duree/60:.0f} min audio — decoupage VAD...', flush=True)
    tranches = decouper(audio)
    print(f'    {len(tranches)} tranches de parole', flush=True)
    suffixe = f'-s{shard[0]}' if shard else ''
    fait = charger_checkpoint(vid + suffixe)
    chk = open(os.path.join(WORK, f'chk-{vid}{suffixe}.jsonl'), 'a', encoding='utf-8')
    t0 = time.time()
    for i, (deb, fin) in enumerate(tranches):
        if shard and i % shard[1] != shard[0]:
            continue
        if i in fait:
            continue
        texte = transcrit_tranche(model, audio, deb, fin)
        fait[i] = {'i': i, 'start': round(deb, 1), 'end': round(fin, 1), 'text': texte}
        chk.write(json.dumps(fait[i], ensure_ascii=False) + '\n')
        chk.flush()
        if i % 10 == 9:
            rythme = (time.time() - t0) / max(1, sum(1 for k in fait if k <= i))
            reste = (len(tranches) - i - 1) * rythme
            print(f'    {i+1}/{len(tranches)} tranches — reste ~{reste/60:.0f} min', flush=True)
    chk.close()
    if shard:
        print(f'    shard {shard[0]}/{shard[1]} terminé — {sum(1 for k in fait)} tranches', flush=True)
        return True
    lexique = charger_lexique()
    segs = []
    for i in sorted(fait):
        d = fait[i]
        texte = appliquer_lexique(d['text'], lexique) if lexique else d['text']
        if not texte.strip():
            continue
        segs.append({'start': d['start'], 'end': d['end'], 'original': texte, 'machine': texte,
                     'fr': '', 'ar': '', 'en': '', 'note': ''})
    if not segs:
        print('    aucun segment, anormal - pas de poussee'); return False
    print(f'    {len(segs)} segments pousses', flush=True)
    payload = {'video': video_id, 'spoken_language': 'wo', 'segments': segs, 'status': 'draft'}
    if existing:
        api(f"/items/transcriptions/{existing[0]['id']}", 'PATCH', payload)
        print(f"    transcription {existing[0]['id']} mise a jour")
    else:
        r = api('/items/transcriptions', 'POST', payload)
        print(f"    transcription {r['data']['id']} creee")
    return True

def fusionner(vid, audio_path_tranches=None):
    """Assemble tranches du checkpoint principal et des shards dans l'ordre, pousse."""
    flt = urllib.parse.quote(json.dumps({'youtube_id': {'_eq': vid}}))
    vids = api(f'/items/videos?limit=1&fields=id&filter={flt}')['data']
    if not vids:
        print('video absente'); return False
    video_id = vids[0]['id']
    flt2 = urllib.parse.quote(json.dumps({'video': {'_eq': video_id}}))
    existing = api(f'/items/transcriptions?limit=1&fields=id,status&filter={flt2}')['data']
    if existing and existing[0].get('status') == 'published':
        print('transcription publiee, jamais remplacee'); return True
    import glob
    fait = {}
    for f in glob.glob(os.path.join(WORK, f'chk-{vid}*.jsonl')):
        for ligne in open(f, encoding='utf-8'):
            ligne = ligne.strip()
            if ligne:
                d = json.loads(ligne)
                fait[d['i']] = d
    lexique = charger_lexique()
    segs = []
    for i in sorted(fait):
        d = fait[i]
        texte = appliquer_lexique(d['text'], lexique) if lexique else d['text']
        if not texte.strip():
            continue
        segs.append({'start': d['start'], 'end': d['end'], 'original': texte, 'machine': texte,
                     'fr': '', 'ar': '', 'en': '', 'note': ''})
    if not segs:
        print('aucun segment'); return False
    print(f'{len(segs)} segments fusionnes depuis {len(fait)} tranches', flush=True)
    payload = {'video': video_id, 'spoken_language': 'wo', 'segments': segs, 'status': 'draft'}
    if existing:
        api(f"/items/transcriptions/{existing[0]['id']}", 'PATCH', payload)
        print(f"transcription {existing[0]['id']} mise a jour")
    else:
        r = api('/items/transcriptions', 'POST', payload)
        print(f"transcription {r['data']['id']} creee")
    return True

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        print('usage: transcribe-kiriku.py <youtube_id> [...]'); return 1
    if '--merge' in sys.argv:
        return 0 if fusionner(args[0]) else 1
    os.makedirs(WORK, exist_ok=True)
    from faster_whisper import WhisperModel
    model = WhisperModel(KIRIKU_DIR, device='cpu', compute_type='int8',
                         cpu_threads=int(os.environ.get('WOLOF_THREADS', '4')))
    shard = None
    for a in sys.argv:
        if a.startswith('--shard'):
            k, n = a.split('=')[1].split('/') if '=' in a else a.replace('--shard', '').split('/')
            shard = (int(k), int(n))
    ok = True
    for vid in args:
        try:
            ok = process(model, vid, shard) and ok
        except Exception as e:
            print(f'    ERREUR: {e}', flush=True)
            ok = False
    return 0 if ok else 1

if __name__ == '__main__':
    sys.exit(main())
