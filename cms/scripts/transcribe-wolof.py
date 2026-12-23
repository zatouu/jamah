# -*- coding: utf-8 -*-
"""Transcription wolof assistee d'une video YouTube -> brouillon dans Directus.

Le modele ASR (whisper-small fine-tune wolof, converti ctranslate2 int8) est
telecharge depuis la release GitHub `wolof-asr-v1` si absent. La transcription
est un BROUILLON de relecture : jamais publiee automatiquement ; une
transcription publiee n'est jamais remplacee.

Environnement :
  DIRECTUS_URL       (ex. https://cms.sayroulabad.com)
  DIRECTUS_TOKEN     jeton statique d'automatisation
  WOLOF_MODEL_DIR    dossier du modele ct2 (defaut: ./wolof-ct2)
  GH_TOKEN           pour telecharger l'asset de release si depot prive

Usage : python transcribe-wolof.py <youtube_id> [autre_id ...]
        python transcribe-wolof.py --missing   (toutes les videos sans transcription)
Sortie : code 0 si tout est transcrit, 1 si au moins une erreur.
"""
import sys, os, json, time, subprocess, tarfile, urllib.request, urllib.parse
import numpy as np

BASE = os.environ.get('DIRECTUS_URL', 'https://cms.sayroulabad.com').rstrip('/')
TOKEN = os.environ.get('DIRECTUS_TOKEN', '')
MODEL_DIR = os.environ.get('WOLOF_MODEL_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wolof-ct2'))
REPO = os.environ.get('GITHUB_REPOSITORY', 'zatouu/jamah')
WORK = os.environ.get('WOLOF_WORK', '/tmp/wolof-work')

def api(path, method='GET', body=None):
    req = urllib.request.Request(BASE + path, method=method,
        headers={'Authorization': f'Bearer {TOKEN}', 'Content-Type': 'application/json'})
    if body is not None:
        req.data = json.dumps(body).encode('utf-8')
    return json.load(urllib.request.urlopen(req, timeout=60))

def ensure_model():
    if os.path.exists(os.path.join(MODEL_DIR, 'model.bin')):
        return
    os.makedirs(MODEL_DIR, exist_ok=True)
    tar_path = os.path.join(WORK, 'dikkte-ct2.tar.gz')
    os.makedirs(WORK, exist_ok=True)
    print('telechargement du modele ct2...', flush=True)
    token = os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN') or ''
    url = f'https://github.com/{REPO}/releases/download/wolof-asr-v1/dikkte-ct2.tar.gz'
    req = urllib.request.Request(url)
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    with urllib.request.urlopen(req, timeout=120) as r, open(tar_path, 'wb') as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
    with tarfile.open(tar_path, 'r:gz') as t:
        t.extractall(MODEL_DIR, filter='data')
    print('modele extrait', flush=True)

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
    """Lexique de corrections validees (machine -> forme correcte), recolte des relectures.
    Fichier cms/scripts/wolof-lexicon.json : {"forme erronee": "forme correcte", ...}.
    Applique mot a mot (frontieres), jamais en sous-chaine."""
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

def charger_dictionnaire():
    """Formes wolof en orthographe officielle récoltées de jangileen.kalam-alami.net
    (validation interne — voir harvest-wolof-dictionary.py)."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wolof-dictionary.json')
    if not os.path.exists(path):
        return []
    try:
        data = json.load(open(path, encoding='utf-8'))
        return [e['wo'] for e in data.get('entries', [])]
    except Exception:
        return []


def build_initial_prompt():
    """Biaisage en amont (levier prévu dans AGENTS.md) : une phrase en orthographe
    officielle correcte oriente whisper vers les formes validées. Opt-in via WOLOF_INITIAL_PROMPT :
    'off' (défaut) = désactivé tant que l'effet n'est pas mesuré sur une vidéo témoin ;
    'auto' = phrase socle, tout autre texte = utilisé tel quel.
    Les mots du dictionnaire récolté servent de référence pour écrire la phrase socle."""
    mode = os.environ.get('WOLOF_INITIAL_PROMPT', 'off')
    if mode == 'off':
        return None
    if mode != 'auto':
        return mode
    return ('Asalaam malekum. Maa ngi di wax ci àddina ak àkhirat, ci yoonu àlluwa ak jubaxanti. '
            'Bëgg naa leen, dimbali nit lu am solo la, te jàmm nga am ci xol.')


def transcribe(model, audio):
    segments, _info = model.transcribe(audio, vad_filter=True, beam_size=1, word_timestamps=True,
        no_repeat_ngram_size=3, repetition_penalty=1.2, task='transcribe',
        initial_prompt=build_initial_prompt())
    words = []
    for seg in segments:
        for w in (seg.words or []):
            words.append((w.start, w.end, w.word))
    segs = []
    cur_words, cur_start, last_end = [], None, 0.0
    TARGET, PAUSE, MINLEN = 12.0, 0.6, 4.0
    for ws, we, w in words:
        if cur_start is None:
            cur_start = ws
        gap = ws - last_end
        dur = we - cur_start
        if cur_words and ((dur >= TARGET) or (gap > PAUSE and dur >= MINLEN)):
            segs.append({'start': round(cur_start, 1), 'end': round(last_end, 1), 'original': ''.join(cur_words).strip()})
            cur_words, cur_start = [], ws
        cur_words.append(w)
        last_end = we
    if cur_words:
        segs.append({'start': round(cur_start, 1), 'end': round(last_end, 1), 'original': ''.join(cur_words).strip()})
    lexique = charger_lexique()
    if lexique:
        for s in segs:
            s['original'] = appliquer_lexique(s['original'], lexique)
    for s in segs:
        s.update({'fr': '', 'ar': '', 'en': '', 'note': ''})
    return segs

def videos_sans_transcription():
    vids = api('/items/videos?limit=-1&fields=id,youtube_id,status')['data']
    trans = api('/items/transcriptions?limit=-1&fields=video')['data']
    done = {t['video'] for t in trans}
    return [v['youtube_id'] for v in vids if v['youtube_id'] and v['id'] not in done]

def process(model, vid):
    print(f'--- {vid}', flush=True)
    flt = urllib.parse.quote(json.dumps({'youtube_id': {'_eq': vid}}))
    vids = api(f'/items/videos?limit=1&fields=id&filter={flt}')['data']
    if not vids:
        print(f'    video absente de Directus, ignoree'); return False
    video_id = vids[0]['id']
    flt2 = urllib.parse.quote(json.dumps({'video': {'_eq': video_id}}))
    existing = api(f'/items/transcriptions?limit=1&fields=id,status&filter={flt2}')['data']
    if existing and existing[0].get('status') == 'published':
        print(f'    transcription publiee, jamais remplacee'); return True
    audio_path = os.path.join(WORK, f'aud-{vid}.webm')
    os.makedirs(WORK, exist_ok=True)
    if not os.path.exists(audio_path):
        clients = os.environ.get('YTDLP_CLIENTS', 'tv_embedded,android,web').split(',')
        err = None
        for client in clients:
            r = subprocess.run([sys.executable, '-m', 'yt_dlp', '-f', 'bestaudio', '--no-progress',
                '--extractor-args', f'youtube:player_client={client.strip()}',
                '-o', os.path.join(WORK, f'aud-{vid}.%(ext)s'),
                f'https://www.youtube.com/watch?v={vid}'], capture_output=True, text=True)
            if r.returncode == 0:
                err = None
                break
            err = r.stderr[-400:] if r.stderr else 'echec inconnu'
            print(f'    client {client.strip()} refuse: {err[:120]}', flush=True)
        if err is not None:
            raise RuntimeError(f'yt-dlp echoue sur tous les clients: {err}')
    audio = decode(audio_path)
    t0 = time.time()
    segs = transcribe(model, audio)
    print(f"    {len(audio)/16000/60:.0f} min audio -> {len(segs)} segments en {time.time()-t0:.0f}s", flush=True)
    if not segs:
        print('    aucun segment, anormal - pas de poussee'); return False
    payload = {'video': video_id, 'spoken_language': 'wo', 'segments': segs, 'status': 'draft'}
    if existing:
        api(f"/items/transcriptions/{existing[0]['id']}", 'PATCH', payload)
        print(f"    transcription {existing[0]['id']} mise a jour")
    else:
        r = api('/items/transcriptions', 'POST', payload)
        print(f"    transcription {r['data']['id']} creee")
    return True

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--missing' in sys.argv:
        args = videos_sans_transcription()
        print(f'{len(args)} videos sans transcription', flush=True)
    if not args:
        print('rien a transcrire'); return 0
    ensure_model()
    from faster_whisper import WhisperModel
    model = WhisperModel(MODEL_DIR, device='cpu', compute_type='int8')
    ok = True
    for vid in args:
        try:
            ok = process(model, vid) and ok
        except Exception as e:
            print(f'    ERREUR: {e}', flush=True)
            ok = False
    return 0 if ok else 1

if __name__ == '__main__':
    sys.exit(main())
