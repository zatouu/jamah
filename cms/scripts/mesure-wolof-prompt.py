# -*- coding: utf-8 -*-
"""Mesure de l'effet initial_prompt sur la transcription wolof — video temoin.
Deux passes sur la meme fenetre audio, metriques comparatives. Jamais de publication :
sortie JSON + console uniquement."""
import sys, os, io, json, time, re
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
import numpy as np

os.environ.setdefault('WOLOF_WORK', '/tmp/wolof-work')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util
spec = importlib.util.spec_from_file_location('tw', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'transcribe-wolof.py'))
tw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tw)

FENETRE = (60.0, 540.0)  # 8 min de parole apres l'intro

print('decodage audio...', flush=True)
audio = tw.decode('os.environ.get('WOLOF_TEMOIN_AUDIO', 'temoin.webm')')
sr = 16000
seg = audio[int(FENETRE[0]*sr):int(FENETRE[1]*sr)]
print(f'fenetre: {len(seg)/sr:.0f}s', flush=True)

print('chargement modele...', flush=True)
from faster_whisper import WhisperModel
model = WhisperModel(tw.MODEL_DIR, device='cpu', compute_type='int8')

resultats = {}
for mode in ('off', 'auto'):
    os.environ['WOLOF_INITIAL_PROMPT'] = mode
    t0 = time.time()
    # reproduction exacte de l'appel de production
    segments, info = model.transcribe(seg, vad_filter=True, beam_size=1, word_timestamps=True,
        no_repeat_ngram_size=3, repetition_penalty=1.2, task='transcribe',
        initial_prompt=tw.build_initial_prompt())
    segs, logprobs, mots = [], [], []
    for s in segments:
        segs.append({'start': round(s.start,1), 'end': round(s.end,1), 'text': s.text.strip(),
                     'avg_logprob': round(s.avg_logprob, 3)})
        logprobs.append(s.avg_logprob)
        for w in (s.words or []):
            mots.append(w.word)
    duree = time.time() - t0
    resultats[mode] = {'segments': segs, 'mots': mots, 'logprobs': logprobs, 'duree_calcul': round(duree,1)}
    print(f'[{mode}] {len(segs)} segments, {len(mots)} mots, calcul {duree:.0f}s', flush=True)

os.environ['WOLOF_INITIAL_PROMPT'] = 'off'

# --- metriques ---
dico = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wolof-dictionary.json'), encoding='utf-8'))
formes = set()
for e in dico['entries']:
    formes.add(e['wo'].lower())
    for v in re.split(r'[,;/]', e['wo']):
        formes.add(v.strip().lower())
print('formes dictionnaire:', len(formes))

def tokens(mots):
    out = []
    for m in mots:
        for t in re.split(r'\s+', m):
            t = t.strip().strip('.,!?;:«»()').lower()
            if re.match(r'^[a-zàâäéèêëîïôöùûüñŋéëïàâç\-]+$', t) and len(t) > 1:
                out.append(t)
    return out

rapport = {}
for mode in ('off', 'auto'):
    r = resultats[mode]
    tk = tokens(r['mots'])
    hits = sum(1 for t in tk if t in formes)
    rapport[mode] = {
        'tokens': len(tk),
        'dico_hits': hits,
        'dico_taux': round(hits / max(1, len(tk)), 4),
        'logprob_moyen': round(float(np.mean(r['logprobs'])), 4) if r['logprobs'] else None,
        'logprob_p10': round(float(np.percentile(r['logprobs'], 10)), 4) if r['logprobs'] else None,
        'segments': len(r['segments']),
        'duree_calcul': r['duree_calcul'],
    }

# diff des formes : alignement simple des sequences de tokens
import difflib
t_off = tokens(resultats['off']['mots'])
t_auto = tokens(resultats['auto']['mots'])
sm = difflib.SequenceMatcher(None, t_off, t_auto, autojunk=False)
vers_dico, hors_dico, neutres = 0, 0, 0
exemples = []
for tag, i1, i2, j1, j2 in sm.get_opcodes():
    if tag in ('replace', 'insert', 'delete'):
        a, b = t_off[i1:i2], t_auto[j1:j2]
        for x, y in zip(a, b):
            xa, ya = x in formes, y in formes
            if not xa and ya:
                vers_dico += 1
                if len(exemples) < 12: exemples.append(f'{x} -> {y} [vers dico]')
            elif xa and not ya:
                hors_dico += 1
                if len(exemples) < 12: exemples.append(f'{x} -> {y} [HORS dico]')
            elif x != y:
                neutres += 1
                if len(exemples) < 12: exemples.append(f'{x} -> {y}')
rapport['diff'] = {'vers_dico': vers_dico, 'hors_dico': hors_dico, 'neutres': neutres, 'exemples': exemples}

json.dump({'rapport': rapport, 'resultats': {m: resultats[m]['segments'] for m in resultats}},
          open('os.environ.get('WOLOF_MESURE_OUT', 'mesure-prompt.json')', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps(rapport, ensure_ascii=False, indent=1))
