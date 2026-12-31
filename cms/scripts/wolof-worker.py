# -*- coding: utf-8 -*-
"""Worker local de transcription wolof — surveille le CMS et traite les demandes.

Architecture imposee par les contraintes documentees dans AGENTS.md :
YouTube refuse les IP de datacenter (VM, CI) — le telechargement n'est possible
que depuis une IP residentielle, et la transcription whisper exige un vrai CPU.
Ce worker tourne donc sur la machine locale (demarrage automatique Windows).

Semantique de declenchement (cote admin Directus) :
  creer une transcription en BROUILLON avec segments VIDES liee a une video
  => le worker la detecte, telecharge l'audio, transcrit, remplit les segments.
  L'item reste en brouillon : la relecture humaine decide de la publication.
  Echec : l'erreur est ecrite dans le champ notes ; re-editer l'item (le sauvegarder)
  relance une tentative (la date_updated change).

Jamais de remplacement : une transcription publiee ou deja remplie n'est pas touchee.

Environnement :
  DIRECTUS_URL    (defaut https://cms.sayroulabad.com)
  DIRECTUS_TOKEN  ou fichier .token dans le dossier d'etat
  WOLOF_WORKER_STATE  dossier d'etat (defaut: D:/jamah-site/data/wolof-worker)
  WOLOF_WORKER_POLL   intervalle en secondes (defaut 150)
"""
import sys, os, json, time, subprocess, traceback

BASE = os.environ.get('DIRECTUS_URL', 'https://cms.sayroulabad.com').rstrip('/')
STATE = os.environ.get('WOLOF_WORKER_STATE', 'D:/jamah-site/data/wolof-worker')
POLL = int(os.environ.get('WOLOF_WORKER_POLL', '150'))
SCRIPTS = os.path.dirname(os.path.abspath(__file__))
MAX_ESSAIS = 3

os.makedirs(STATE, exist_ok=True)

def token():
    t = os.environ.get('DIRECTUS_TOKEN', '').strip()
    if t:
        return t
    f = os.path.join(STATE, '.token')
    return open(f, encoding='utf-8').read().strip() if os.path.exists(f) else ''

TOK = token()

def api(path, method='GET', body=None):
    import urllib.request
    req = urllib.request.Request(BASE + path, method=method,
        headers={'Authorization': f'Bearer {TOK}', 'Content-Type': 'application/json'})
    if body is not None:
        req.data = json.dumps(body).encode('utf-8')
    return json.load(urllib.request.urlopen(req, timeout=60))

def charger_etat():
    f = os.path.join(STATE, 'etat.json')
    if os.path.exists(f):
        try:
            return json.load(open(f, encoding='utf-8'))
        except Exception:
            pass
    return {}

def sauver_etat(e):
    json.dump(e, open(os.path.join(STATE, 'etat.json'), 'w', encoding='utf-8'), indent=1)

def demandes():
    """Transcriptions brouillon sans segments = demandes de transcription."""
    flt = ('filter[status][_eq]=draft&filter[segments][_null]=true'
           '&fields=id,video,notes,date_updated&limit=-1')
    return api(f'/items/transcriptions?{flt}')['data']

def youtube_id_de(video):
    d = api(f'/items/videos/{video}?fields=id,youtube_id,status')['data']
    return d.get('youtube_id') if d else None

def note_echec(item_id, message):
    try:
        api(f'/items/transcriptions/{item_id}', 'PATCH',
            {'notes': f'[worker] échec {time.strftime("%d/%m %H:%M")} — {message[:300]}'
                      ' — corrigez puis ré-enregistrez pour relancer.'})
    except Exception:
        pass

def effacer_note_worker(item_id, notes):
    if notes and notes.startswith('[worker]'):
        try:
            api(f'/items/transcriptions/{item_id}', 'PATCH', {'notes': None})
        except Exception:
            pass

def traiter(item):
    """Une demande : telecharge + transcrit + pousse. Retourne True si rempli."""
    vid = youtube_id_de(item['video'])
    if not vid:
        note_echec(item['id'], 'video sans youtube_id')
        return False
    print(f'[worker] item {item["id"]} — video youtube {vid}', flush=True)
    # moteur : kiriku par defaut (arbitrage 31/12/2026 — plus fidele au vocabulaire
    # religieux, chunking integre) ; WOLOF_ENGINE=small pour l'ancien pipeline.
    engine = os.environ.get('WOLOF_ENGINE', 'kiriku')
    script = 'transcribe-kiriku.py' if engine == 'kiriku' else 'transcribe-wolof.py'
    r = subprocess.run([sys.executable, '-X', 'utf8', os.path.join(SCRIPTS, script), vid],
        capture_output=True, text=True, encoding='utf-8', errors='replace',
        env={**os.environ, 'DIRECTUS_TOKEN': TOK, 'DIRECTUS_URL': BASE})
    sortie = (r.stdout or '') + (r.stderr or '')
    for ligne in sortie.splitlines():
        print('    ' + ligne, flush=True)
    if r.returncode != 0:
        raise RuntimeError(sortie.strip().splitlines()[-1][:280] if sortie.strip() else 'echec inconnu')
    return True

def un_passage(etat):
    for item in demandes():
        cle = str(item['id'])
        e = etat.get(cle, {'essais': 0})
        # re-edition de l'item par l'utilisateur => compteur remis a zero
        if e.get('date_updated') != item.get('date_updated'):
            e = {'essais': 0, 'date_updated': item.get('date_updated')}
        if e['essais'] >= MAX_ESSAIS:
            continue
        e['essais'] += 1
        e['date_updated'] = item.get('date_updated')
        etat[cle] = e
        sauver_etat(etat)
        try:
            if traiter(item):
                etat.pop(cle, None)
                effacer_note_worker(item['id'], item.get('notes'))
                sauver_etat(etat)
        except Exception as ex:
            print(f'[worker] ECHEC item {item["id"]}: {ex}', flush=True)
            note_echec(item['id'], str(ex))
            sauver_etat(etat)

def main():
    if '--once' in sys.argv:
        etat = charger_etat()
        un_passage(etat)
        return 0
    print(f'[worker] surveillance de {BASE} toutes les {POLL}s — état dans {STATE}', flush=True)
    if not TOK:
        print('[worker] pas de jeton Directus — arrêt', flush=True)
        return 1
    while True:
        try:
            un_passage(charger_etat())
        except Exception:
            traceback.print_exc()
        time.sleep(POLL)

if __name__ == '__main__':
    sys.exit(main() or 0)
