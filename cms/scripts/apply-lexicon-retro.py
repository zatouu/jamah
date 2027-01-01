"""Application retroactive du lexique wolof a une transcription existante.

REGLE DE SECURITE (incident du 31/12/2026 — 14 corrections humaines ecrasees par
une passe aveugle, restaurees depuis sauvegarde) : un segment n'est recompose que
si son texte actuel appartient EXACTEMENT a la chaine machine :
  machine brut | machine+lexique v1 | v2 | v3 | ...
Tout autre texte = correction humaine — INTOUCHABLE.

Historique des versions du lexique (cibles des entrees modifiees au fil du temps) :
  v1 : yinantu/yirantu/yinontu/yinuntu -> "Yonentu" (sans salawat), sans yontu/tiyanii
  v2 : idem + " ﷺ" dans les 4 formes
  v3 : v2 + yontu -> "Yonentu ﷺ", + tiyanii -> "Tijan"
  v4 : v3 + tiyan/tiyanii -> "Tijaan", + cheikh -> "Seex", + respellings Lia
       (addina, xadaraa, aliou, ñeewa, rek, borom, senegal, medina)

Usage : py cms/scripts/apply-lexicon-retro.py <item_id>
"""
import json, re, sys, time, urllib.request, importlib.util, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('tk', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'transcribe-kiriku.py'))
tk = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tk)

def compiler(lex):
    return {re.compile(r'(?<![\wàâéèëîñŋû])' + re.escape(k) + r'(?![\wàâéèëîñŋû])', re.IGNORECASE): v for k, v in lex.items()}

def versions_lexique():
    """retourne [v1, v2, ..., vN] — vN = lexique courant du depot."""
    cur = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wolof-lexicon.json'), encoding='utf-8'))
    v3 = dict(cur)
    for k in ('cheikh', 'addina', 'xadaraa', 'aliou', 'ñeewa', 'rek', 'borom', 'senegal', 'sénégal', 'medina'):
        v3.pop(k, None)
    v3['tiyan'] = 'Tijan'; v3['tiyanii'] = 'Tijan'
    v2 = {k: v for k, v in v3.items() if k not in ('yontu', 'tiyanii')}
    v1 = dict(v2)
    for k in ('yinantu', 'yirantu', 'yinontu', 'yinuntu'):
        v1[k] = 'Yonentu'
    return [compiler(v1), compiler(v2), compiler(v3), compiler(cur)]

def api(tok, path, method='GET', body=None, essais=6):
    for e in range(essais):
        try:
            req = urllib.request.Request('https://cms.sayroulabad.com' + path, method=method,
                headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json'})
            if body is not None:
                req.data = json.dumps(body).encode('utf-8')
            return json.load(urllib.request.urlopen(req, timeout=120))
        except Exception:
            if e == essais - 1: raise
            print(f'  réseau — essai {e+2}/{essais}', flush=True)
            time.sleep(5)

def main():
    item = sys.argv[1] if len(sys.argv) > 1 else '15'
    tok = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'wolof-worker', '.token'), encoding='utf-8').read().strip()
    versions = versions_lexique()
    courant = versions[-1]

    segs = api(tok, f'/items/transcriptions/{item}?fields=segments')['data']['segments']
    amendes = conformes = humains = sans_machine = 0
    for s in segs:
        mach = s.get('machine')
        if not mach:
            sans_machine += 1
            continue
        cur_txt = s['original'].strip()
        chaine = {mach.strip()} | {tk.appliquer_lexique(mach, v).strip() for v in versions}
        if cur_txt in chaine:
            cible = tk.appliquer_lexique(mach, courant).strip()
            if cur_txt != cible:
                s['original'] = cible
                amendes += 1
            else:
                conformes += 1
        else:
            humains += 1

    print(f'{amendes} amendés | {conformes} conformes | {humains} corrections humaines INTOUCHÉES | {sans_machine} sans clé machine', flush=True)
    if amendes:
        api(tok, f'/items/transcriptions/{item}', 'PATCH', {'segments': segs})
        print('POUSSÉ', flush=True)

if __name__ == '__main__':
    main()
