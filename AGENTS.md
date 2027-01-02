# AGENTS.md — jamah-site

## Vérifications
- Site : `cd apps/web && npm run lint && npm run typecheck && npm test && npm run build`
- Search Service : `cd services/search && .venv/Scripts/python -m pytest -q` (Windows ; `py` = Python 3.13 local)
- Compose : `docker compose --env-file .env.example config --quiet`

## Conventions
- Next.js 16 : `src/proxy.ts` (ex-middleware) redirige vers `/fr` ou `/ar` ; `params` est une Promise.
- Langues : `src/i18n/config.ts` ; libellés dans `src/i18n/dictionaries/{fr,ar}.ts` (fr = type de référence).
- Sitemap applicatif : `src/lib/navigation.ts` (slugs = clés des dictionnaires, testé).
- Styles : Tailwind v4, tokens dans `src/app/globals.css` ; propriétés logiques (`ms-`, `ps-`, `start-`) pour le RTL.
- Rubriques : `[...slug]/page.tsx` (vue d'ensemble + sous-rubrique), contenus attendus dans `src/content/editorial-spec.ts`.
  Toute nouvelle rubrique = slug dans `navigation.ts` + libellés FR **et** AR (le test exige des dictionnaires de même structure).
- Liens internes des dictionnaires : vérifiés par `navigation.test.ts` (`isKnownPath`). Anciennes URL → `redirects()` de `next.config.ts`.
- Vidéos : `src/content/videos.ts` (champs `youtube` synchronisés / `editorial` jamais écrasés) ; seules `published` + `public` sont affichées.
- Recherche : `services/search` (FastAPI + Elasticsearch, plugin ICU). Mot à mot (analyseurs `jamah_ar` / `jamah_fr` / `jamah_exact`,
  fuzziness, phrase exacte entre guillemets) + sémantique locale (fastembed, `SEARCH_EMBEDDING_MODEL`, vide = lexical seul),
  fusion RRF calculée en Python (pas le `retriever: rrf` d'ES, soumis à licence). Filtre `status=published` toujours appliqué.
  Paramètre `kind=quran|hadith` = limiter au corpus (pastilles Coran/Hadiths sur la page de recherche) ;
  `locale=fr|ar` = langue d'affichage des titres/extraits (champs text_fr/text_ar/title_ar, alignement par
  marqueurs de versets). `text_tr` = translittération cherchable. Batterie de régression :
  `py tests/regression_queries.py` (10/10 requis avant toute mise en production de la recherche).
  Réindexation sans recalcul : `py -m indexing.reindex_multilang` (vecteurs fusionnés depuis l'export gz),
  rechargement par lots de 400 documents (limite bulk ES) — jamais l'export entier en une fois.
  Le site appelle `SEARCH_API_URL` côté serveur (`src/lib/search.ts`) ; surlignage par marqueurs `\ue000`/`\ue001`, jamais de HTML.
  Ne jamais appeler Elasticsearch ni Mongo depuis le site. Ne pas dépendre de MongoDB Atlas.
- sufi-knowledge (`D:\sufi-knowledge`, Atlas en pause) : **source** de données et de modules à porter, pas un service à raccorder.
- Déploiement production : **push sur main suffit** — la CI puis le workflow `deploy.yml` construisent l'image
  et déploient sur la VM jamah (35.180.202.239). Site `https://sayroulabad.com`, CMS `https://cms.sayroulabad.com` —
  ce sont les deux seules adresses de production, le travail prod se fait et se vérifie dessus.
  NE PAS utiliser `deploy/deploy.sh` vers la VM itvision 52.47.120.35 : script legacy d'une copie de staging
  (jamah.52-47-120-35.sslip.io) — cette VM partagée n'héberge pas la production jamah.
  **Port 8091** (pas 8090) : le service `lifeplus` (binaire /opt/lifeplus, vhost life.itvisionplus.sn, déployé 01/2026)
  occupe 8090 en wildcard — conflit découvert le 04/01, jamah déplacé sur 127.0.0.1:8091 (vhost jamah + deploy.sh alignés).
  Ne pas remettre 8090 sans coordonner avec le déploiement itvision. Le script chmod -R a+rX le standalone avant build
  docker (sinon EACCES — l'umask 077 du tar rend server.js illisible pour l'utilisateur app).
  `SEARCH_API_URL` optionnel (vide = la page de recherche annonce « bientôt »).
- Versions de dépendances épinglées. Pas de nouvelle dépendance npm sans mettre à jour `package-lock.json` (la CI fait `npm ci`).

**Partage éditorial validé (12/12/2026)** : les textes de référence validés (Coran, hadiths — éditions publiées)
restent **immuables**, régénérés depuis les instantanés, jamais édités dans le CMS ; le CMS gère les interprétations,
commentaires et contenus propres de la Jamah. Couches éditoriales du corpus (sens des noms de sourates, futurs noms
de livres de hadiths) : fichiers validables dans `apps/web/src/content/` (ex. `surah-names-fr.ts`, brouillon à valider).

## Contenu trilingue (12/12/2026)

Coran (ar/fr/**en Sahih International**/translittération) et hadiths Bukhari+Muslim (ar/fr/**en** — 102 sans
anglais dans la source, repli français) : lecteurs et recherche localisés selon `locale` (fr/ar/en) — la couche
de traduction des lecteurs suit la langue d'interface. Index `text_en`/`title_en` (analyseur `jamah_en`).
Instantanés : `py -m indexing.fetch_quran` / `fetch_hadith` (en.sahih, en.transliteration, éditions eng-).
Rechargement index : bulk versionné (`data/jamah-es-bulk-vN.jsonl.gz`, régénéré par `indexing.reindex_multilang`,
vecteurs réutilisés tant que `text`/`title` ne changent pas) — charger **sur `/jamah-content/_bulk`** par lots de 400.

## Mémorisation (hifz) — /memorisation

- Moteur :  (SRS dans , IndexedDB  base , libellés trilingues ) ;
  écrans  (hub, session, verse-mask). Tout est local à l'appareil — pas de compte, pas de serveur.
- Conçu « segments chaînés » : un verset aujourd'hui, un vers de poème demain — ne pas lier le moteur au Coran en dur.
- Translittération mot à mot  dans les JSON de sourates (source API Quran.com, alignée 1:1 sur les vrais mots
  arabes — signes de waqf exclus, jamais masqués). Régénération : alignés : 6235/6236 versets
repli proportionnel : 1 — 37:130.
  L'invariant d'alignement est testé sur tout le Coran dans  — toute régénération des données
  de versets doit le faire passer.
- Plan terminé + rien de dû = session de consolidation (versets les plus fragiles + enfilage) : le bouton « Continuer »
  ne doit jamais être mort.
- Audio verset par verset (CDN islamic.network, numérotation globale 1–6236) : lecteur singleton dans
  `apps/web/src/lib/hifz/audio.ts` — verset seul, file continue (`playQueue`), boucle, vitesse persistée.
  Ne jamais intercepter les réponses média dans le service worker : les navigateurs mobiles chargent par
  requêtes Range (206). Pour préserver la fluidité, le service worker ne intercepte plus le flux audio :
  le CDN est lu directement et le téléchargement hors connexion volontaire reste un chantier séparé.
  La file d'écoute et la position sont persistées localement (`jamah-audio-session`) puis reprises en pause.
  CSP : `media-src` et `connect-src` incluent le CDN.
  **Écoute continue = un seul flux (28/12/2026)** : une file est assemblée par `lib/hifz/stream.ts` dans un
  unique élément audio via Media Source (`ManagedMediaSource` sur iPhone) ; `mp3.ts` coupe les silences à la trame
  MP3, sans réencodage. Ne pas revenir au relais entre deux éléments `Audio` : fluide sur PC, il dépend du téléphone
  (refus d'autoplay sur un second élément, latence de démarrage, minuteries). Source des versets : everyayah.com
  (mêmes récitations, CORS ouvert), mise en cache dans `jamah-audio-v2`. Repli : lecture simple depuis le CDN si
  Media Source ou le miroir manque. CSP : `media-src blob:` et `connect-src everyayah.com` obligatoires.
  Réglage de l'enchaînement : `TAIL_MARGIN` dans stream.ts (silence mesuré 135-160 ms). `useSyncExternalStore` exige des instantanés stables (`queueState`).

## Coran audio français (29/12/2026)

**Source** : enregistrement bilingue Al-Houdhaifi (arabe) / Youssouf Leclerc (français, traduction
Hamidullah révisée du Complexe du Roi Fahd — le texte même affiché par la liseuse). Récupéré sur
archive.org (`Al_Quran_French_Translation-Recitation_by_Abdour_Rahman_Al-Houdhaifi`, 114 mp3, ~700 Mo,
da'wa diffusé librement — pas de licence explicite, attribution à soigner). QuranEnc écarté : sa voix
française lit la traduction Ezzairy, différente du site. Ne JAMAIS substituer une autre traduction audio.

**Pipeline local** (`data/coran-audio-fr/`, hors git) : `src/001-114.mp3` sources ;
`segmenter.py` (détection de parole memmap, 8 cœurs max, gros fichiers en dernier) ;
`probe_all.py` (transcription whisper par segment) ; `solver.py` (alignement ordonné fr ↔ référence
Hamidullah, DP) ; `refine.py` (versets absents/douteux : transcription forcée arabe — le Coran récité
est verbatim donc vérifiable, le français = espace entre ancres arabes) ; `cut_all.py` →
`out/fr/{numéro global}.mp3` 44,1 kHz mono 48 kbps (exigé par le parseur MPEG-1 du flux) ;
`upload.sh` → VM `/opt/jamah/data/audio-fr` servi par Caddy `/audio-fr/*` (handle_path, CORS ouvert).
**Piège découpe (30/12)** : les mp3 sources portent un flux mjpeg embarqué (pochette) qui casse
l'extraction ffmpeg (`-ss/-to` sur le mp3 → fichiers de 0,2 s) — `cut_all.py` découpe donc depuis
le wav16 PCM (produit par le probe), jamais depuis le mp3. Détection des tronqués : ratio durée
mesurée/durée attendue des bornes solved < 0,6.
Le lecteur rogne les silences à l'échantillon : les bornes de coupe n'ont pas à être parfaites,
mais aucun fragment d'une autre langue ne doit entrer dans un fichier.

**PRODUCTION COMPLÈTE le 30/12 au soir** : 6 175 versets validés en ligne (61 trous assumés,
cas fusionnés — un second passage ciblé peut les combler). Audit : chaque fichier ré-écouté
par whisper et confronté à Hamidullah, moyenne 0,97, seuil 0,55. Pièges documentés :
`bash` dans un subprocess pythonw tombe sur le bash WSL cassé — l'envoi se fait par
`upload.py` (scp parallèle incrémental), jamais par le vieux `upload.sh`/rsync (absent sous Windows) ;
**vad_filter=True est OBLIGATOIRE pour toute transcription whisper d'audio long mixte ar/fr** —
sans lui, whisper boucle des hallucinations (« Réjeuner » répété pour les basmalas arabes)
et perd 90 % du contenu français (mesuré 01/01 : sourate 7 = 18 mots sans vad vs 119 avec,
transcription parfaite) ; sur les zones courtes déjà découpées le problème ne se pose pas ;
ne jamais lancer un Pool multiprocessing en avant-plan avec timeout (les workers deviennent
orphelins et volent mémoire+CPU — cause des « bad allocation ») ; probe checkpointé
tous les 25 segments (`.partial`, reprise après incident) ; `probe_chunk.py` + `merge_chunks.py`
pour paralléliser une seule sourate par tranches.

**Modes d'écoute** (`audio.ts`) : `ar`/`fr`/`arfr` persistés (`jamah-audio-mode`). `queueForMode`
transforme la file : fr remplace chaque url par `/audio-fr/{global}.mp3`, arfr entrelace.
Suivi du verset par numéro global (`globalAyahFromUrl` marche pour les deux formats d'url),
sauts par groupe de verset, continuation transformée au mode de la file. Récitateur
`ar.hudhaify` disponible — avec lui le mode arfr reproduit l'enregistrement original.
Invariant structurel de l'enregistrement : basmala ar, puis alternance stricte verset ar/fr,
la basmala française fusionne dans l'unité fr du verset 1 ; le changement de langue n'a lieu
qu'aux frontières de versets. NUANCE (02/01) : pour quelques sourates (87 avéré) la basmala
française précède le verset 1 arabe — l'unité v1 est alors DEUX plages concaténées
(champ `spans` dans le solved, produit par ffmpeg atrim+concat dans produce_openings.py).

**Réparation des ouvertures (01-02/01/2027)** — les unités v1 du premier pipeline étaient
corrompues pour ~30 sourates (basmala tronquée/absente, contenu mélangé) : le solver DP
échouait sur les transcriptions d'ouverture bruitées et son repli « ancres arabes »
estimait faux. Méthode de réparation validée — FRANÇAIS D'ABORD : le français est verbatim
(lecture de la traduction publiée), on transcrit l'ouverture en FR forcé mot à mot
(`frtrans_chunk.py` → `out/frtrans-NNN.json`), on repère la basmala à ses deux
« miséricordieux » et on aligne le verset 1 sur la référence — aucune ancre arabe requise
(`solve_openings_v4.py`). La transcription arabe forcée (`repair_openings.py` →
`out/repair-NNN.json`) reste utile structurellement : les passages FRANÇAIS y apparaissent
en pseudo-arabe phonétique, ce qui dessine l'alternance des langues. Pièges : whisper
émet des blocs fusionnés aux timestamps grossières — seuls les word_timestamps sont fiables ;
les lettres initiales (muqattaʿat) sont répétées par le réciteur ET prononcées en français —
matching textuel ambigu, vérifier la zone par l'énergie (creux de silence) ; la vérification
d'une coupure exige beam≥3 + vad_filter (beam 1 laisse tomber la basmala — faux rejets) ;
le critère basmala doit exiger les DEUX « miséricordieux » (la tronquée n'en a qu'un fragment) ;
ne JAMAIS clamper la zone v1 par le v2 legacy des solved (données incohérentes — coupures
à 0,3 s). Production vérifiée : `produce_openings.py` découpe depuis wav16, vérifie contre
basmala+v1 Hamidullah (sim ≥ 0,5 ET basmala stricte) AVANT de remplacer — rien n'est livré
non vérifié.

**Réparation des trous intérieurs (02/01/2027)** — 46 versets manquants comblés, méthode :
transcription FR mot à mot beam 5 de fenêtres LARGES (±20 s autour des voisins — whisper
meurt de faim sur les fenêtres étroites, hallucinations numériques « 2. 6. 15. » sur les
zones denses), alignement multi-ancre de la référence (`solve_holes.py` — le premier mot
est souvent mal entendu : « vois »/« vous », « quiconque »/« qui congue »), puis rezonnage
par l'ÉNERGIE (`rezone_trous.py`) car les word_timestamps whisper S'EFFONDRENT sur les
versets courts (tous les mots à la même seconde — zones de 0,2 s !). Garde-fous appris :
difflib.SequenceMatcher est INUTILISABLE comme métrique sur longs textes bruités
(autojunk — mesuré 0,21 sur un fichier parfait noté 0,93 en alignement ordonné de tokens —
`produce_trous.py` utilise l'alignement ordonné) ; les zones héritées du vieux solver sont
souvent FAUSSES pour les voisins — la fenêtre peut amputer le verset cherché, il faut
transcrire large et lire le flux ; l'audit qualité (`qa_trous.py`) exige verset complet +
début dans la 1re seconde + fin dans la dernière — les contaminations de bord (parole
étrangère en tête/queue) se corrigent par trim ffmpeg du FICHIER (pas besoin de rezoner) ;
les versets de lettres (42:2 « Aîn Sîn Qâf ») ne sont pas vérifiables par whisper — acceptation
structurelle documentée ; les refrains répétés (sourate 55) se départagent uniquement par
la contrainte des voisins. Cas manuels notables : 60:1 (arabe 82 s, français à 87-127 s) ;
23:117/118 fusionnés en un seul fichier — splittés par trim ; 4:94 verset de 35 s dont la
fenêtre héritée était entièrement fausse.
**TROU ASSUMÉ DÉFINITIF : 20:16** — le bloc 242-250 s de la sourate 20 est intégralement
ARABE (transcription ar exacte du verset, whisper-fr vide sur tous réglages, pas de silence
interne) : le français du verset 16 est ABSENT de l'enregistrement source — défaut de montage
de l'original archive.org. Ne jamais livrer de fichier pour ce verset (un fichier arabe dans
le flux français est pire qu'un trou). Une copie alternative de la sourate 20 sur archive.org
pourrait un jour le combler.

## Accès Elasticsearch production (19/12/2026)

- VM : `ssh jamah-vm` (alias dans ~/.ssh/config — 35.180.202.239, user ubuntu, clé ~/.ssh/utils.pem).
- ES n'expose **aucun port** publiquement (réseau docker interne, xpack.security désactivé — la sécurité
  repose entièrement sur SSH). Ne jamais publier 9200 sur l'hôte.
- **Tunnel** : `./deploy/es-tunnel.sh [port]` (défaut 9200) — résout l'IP interne du conteneur à chaque
  lancement, Ctrl+C pour fermer. Puis `curl http://localhost:9200/_cat/indices?v`, elasticvue, ou Kibana
  local pointé sur le tunnel. Index unique : `jamah-content` (~16 600 docs, analyseurs jamah_ar/fr/en/exact,
  vecteurs e5-large — d'où les ~415 Mo).

## Corpus poétique — source canonique numérique (20/12/2026)

**Découverte décisive** : l'application officielle communautaire « ad-Dawâwîn as-Sitt »
(com.bayeniasse.diwane, Play Store, gratuite) embarque `assets/diwane.db` (SQLite, 41 Mo) avec
le texte arabe vocalisé VÉRIFIÉ de tous les recueils poétiques de Cheikh Ibrâhîm Niass,
la translittération communautaire, et la traduction française officielle pour les 3 premiers
diwans (taysir 392v, iksir 487v, salwat 435v). Copie locale : `data/telegram-baye/out/diwane.db`
(hors git — extraite de l'XAPK dans `out/diwane.apk`). Table `verses` (verse_text_ar,
transcription, traduction_fr/en, ord), table `books` (recueils type=0, poèmes enfants via
tree_path), tatweel décoratifs à nettoyer. Générateur : `py data/telegram-baye/gen_diwan_app.py
<db> <book_id> <outdir>` — un poème = une page, un vers = un passage ; supporte les surcharges
`translations.json` (clés page:index) pour les vers SANS traduction officielle (diwan4+).
Correspondances : diwan7=Nur al-Haqq, diwan8=Sayr al-Qalb, diwan9=Kanz al-Arifin (numérotation
communautaire ≠ ordre de l'app). **Translittérateur style wolof** (25/12/2026) : `data/telegram-baye/translit_wolof.py` — arabe vocalisé →
translittération communautaire reproductible (macrons, assimilation solaires, hyphenation article, waqf final).
Validé sur les vers 1-26 authentiques de Ruh al-Adab ; artefacts mineurs connus (aide de lecture, pas académique).
Utilisé pour les vers 27-108 de Ruh al-Adab (`fill_ruh_tr.py`) — réutilisable pour le corpus Jamiou.

**Les 9 recueils sont publiés** (4 116 vers) — l'OCR des diwans
est devenu inutile et a été retiré de la queue (reste : ruh-adab, jamiou1-6).

## Recherche en production (14/12/2026)

- Service live : elasticsearch + search (profil `search` du compose) tournent sur la VM ; `SEARCH_API_URL=http://search:8000`
  est câblé, `SEARCH_EMBEDDING_MODEL=intfloat/multilingual-e5-large`. L'API n'est pas exposée publiquement — le site
  l'appelle en interne côté serveur ; l'indexation se fait **dans le conteneur** (`docker cp` du script + docs,
  `docker compose exec -e SEARCH_API_URL=http://localhost:8000 -e SEARCH_INDEX_TOKEN=$TOKEN search python ...`).
- Corpus indexé : Coran 1 594 passages (unité = rukūʿ subdivisé à 1600 car., pas verset isolé — 1 594 couvre tout
  le Coran), hadiths 14 896 (Bukhari+Muslim), Jawāhir al-Maʿānī 155 passages bilingues (OCR arabe + français natif,
  indexés le 14/12 — OCR brut non relu, trouvable mais **pas affichable comme référence**),
  diwans 723 passages (`kind=poem`, ids `diwan:<slug>:<poème>:<versets>` — 9 recueils, chunks à frontières
  de versets sans jamais traverser un poème, français d'abord pour l'embedding ; anglais officiel des diwans 1-3
  depuis `diwane.db`, diwans 4-9 : anglais chantier non relu (2 756 vers — marathon terminé 12/2026 :
  diwan4 367 + diwan5 441 + diwan6 549 + kanz 284 + nur 435 + sayr 680, couverture exacte vers français =
  vers anglais pour chaque recueil, batches dans `data/telegram-baye/batch_en_*.py`, fusion `merge_en.py <slug>`).
  Pipeline : `py -m indexing.diwan_documents`
  (aperçu), `py -m indexing.build_bulk_v5` (vecteurs diwans calculés localement — fastembed 0.7.4, même version
  que la production, sinon les espaces de vecteurs divergent), `indexing/load_bulk.py` dans le conteneur
  (lots de 400 sur `/jamah-content/_bulk`). Chargement additif — les docs Jawahir/Coran/hadiths sont préservés ;
  rollback = suppression par préfixe d'id `diwan:`.
- **Déploiement bulk — chaîne éprouvée 5× en production (12/2026)** : build local (~3 min grâce au cache
  de vecteurs par hash d'entrée — l'entrée d'embedding = français+arabe, l'anglais vit dans `text_en` au
  lexical seul, donc ajouter l'anglais ne recalcule rien) → scp vers `jamah-vm:/tmp/` →
  `docker cp` vers **jamah-search-1**:/tmp (pas /app ni /srv/data — permissions) + copier
  `/opt/jamah/services/search/indexing/load_bulk.py` de la VM vers /tmp du conteneur →
  `docker exec -d jamah-search-1 sh -c 'python /tmp/load_bulk.py /tmp/jamah-es-bulk-v5.jsonl.gz http://elasticsearch:9200 jamah-content > /tmp/load-v5.log 2>&1'`
  (**3 arguments obligatoires**) → suivre le log (~10-12 min, 17 213 actions, 0 erreur exigé) →
  compte index exact 17 368 → restart via `/opt/jamah/deploy/compose.prod.yml` (`docker compose -f compose.prod.yml restart search`) →
  vérif bout en bout : `match_phrase` sur `text_en` avec une phrase distinctive dans le conteneur elasticsearch.
  **Piège migration VM (04/01)** : la VM production actuelle (35.180.202.239) avait un index sans les diwans
  (16 645 docs au lieu de 17 368 — la baseline n'avait jamais reçu le chargement bulk des recueils). Leçon :
  après toute réinstallation/migration du stack search, rejouer le chargement bulk complet — le loader est
  additif (upsert par id), rien n'est perdu. Compte de référence à jour : **17 389 documents** (base 16 645
  + 723 chunks diwans + 21 chunks ruh-al-adab — ruh-al-adab indexé le 04/01 via JSON_WORKS dans
  diwan_documents.py, même motif d'id → liens liseuse automatiques).
  **Si scp se fige** (arrivé à 99,986 %) : ne pas tout renvoyer — comparer les sha256 par blocs de 4 Mo
  (44 blocs, un python de chaque côté), ne renvoyer que les blocs corrompus et les écrire à l'offset exact
  (`open(...,'r+b').seek(bloc*4MiB).write(patch)`), puis vérifier le sha256 total. Prouvé : 1 seul bloc
  corrompu sur 44, réparé en 1 min au lieu de 20 min de re-upload.
- Batterie de régression : `py tests/regression_queries.py --api http://localhost:8001` avec tunnel
  `ssh -L 8001:<ip conteneur search>:8000` — 16/16 exigé (10 cas historiques + 6 cas diwans).
- **Seuil sémantique (mesuré 22/12)** : les cosinus e5-large sur ce corpus sont tassés — bruit ≤ 0.818,
  pertinence ≥ 0.834. `SEARCH_SEMANTIC_MIN_SIMILARITY=0.826` (dans .env prod, passé par compose) coupe le bruit
  qui noyait les matches lexicaux exacts (la translittération, accès premier aux poèmes, était inutilisable :
  le poids sémantique ×2 en RRF fait que tout hit sémantique seul bat le meilleur hit lexical seul).
  ES compare le seuil en cosinus BRUT, avant transformation en score `(1+cos)/2`. Sans mesure nouvelle,
  ne pas baisser ce seuil. Attention : fastembed ≥ 0.7 passe e5 en mean pooling — vecteurs documents et
  requêtes doivent être calculés avec la même version (0.7.4 partout actuellement).
- **Mémoire** : le modèle e5-large coûte ~1,5 Go au repos (limite 2 Go) ; l'indexation par lots fait monter la
  pression — surveiller `docker stats`, redémarrer `search` après une grosse indexation pour repartir d'une base saine.
  Si OOM récurrents : envisager e5-small ou lexical seul. VM 4 Go : disponible total ~500 Mo en régime de croisière.
- Pipeline OCR réutilisable dans `data/yawahir-al-maani/` (hors git) : PDF bilingue → pdftotext (français natif)
  + Tesseract ara ligne par ligne (arabe, l'embarqué PDF est inutilisable) → fusion page par page → POST /v1/documents.
  Le manifest (`out/manifest.json`) documente qualité et validation de chaque corpus traité.

## Corpus Telegram Baye (`data/telegram-baye/`, hors git) — 17/12/2026

Livres et documents récupérés d'un canal Telegram, en cours d'ingestion. `inbox/` = PDF sources immuables
(ne pas renommer), `out/inventory.json` = registre sha256/profil/stratégie par document. Validations de la
Jamah obtenues pour diffusion ; décision validée : traduction automatique fr↔ar en couche optionnelle avec
mention « automatique », remplaçable par correction humaine.

**Ingestion de l'export du canal (18/12/2026)** : le canal « Bibliothèque Cheikh Ibrahim Niass Baye » a été
exporté dans `C:\Users\ASUS\Downloads\Telegram Desktop\ChatExport_2026-12-19` (files/ + result.json).
**Export complet depuis le 19/12** (dossier `ChatExport_2026-12-19 (1)` : result.json valide, 298 messages,
2021-10 → 2026-05, id 305) — l'ancien dossier était tronqué au message 205. Les métadonnées messages
(légendes, dates) sont exploitables pour enrichir la provenance. `suite/` est aussi scanné ; 2 fichiers
non-PDF en attente (FAHAZI(HI) SALAMOUN.doc, Lumiere-sur-la-Tijaniyya.docx). Trilogie Jawahir ar-Rasa'il
complète et saine (vol. 1-2-3 = 79+95+161p). `py data/telegram-baye/ingest_export.py` (`--report` = analyse
sans rien copier) : scanne export + PDFs racine, sha256 caché dans `out/hash-cache.json`, copie canonique
vers inbox/, met à jour inventory.json — **idempotent**, clé = sha256 (anciennes entrées au hash tronqué
16 hex : correspondance par préfixe, complétées au passage). État après ingestion : **181 documents** dont
57 groupes de doublons exacts fusionnés. Variantes comparées visuellement — `superseded_by` dans inventory
(non destructif) : chants_du_zikr → garder **(2)** (couverture en plus) ; Jamiou 1/2/4 et SALWATU SHUJUNI
→ garder la version sans « (1) » (même scan, meilleure couche texte). Rapport : `out/ingest-report.json`.
**Profilage fait (18/12/2026)** : `py data/telegram-baye/profile_inventory.py` [--force/--limit] —
pdfinfo + pdftotext sur échantillon + détection grandes images (pypdf) ; idempotent, n'écrase jamais les
11 fiches manuelles (profile str). Chaque document reçoit profile{profil,pages,chars_par_page,scan_ratio,
vocalisation} + strategy mécanique. Bilan : 73 scans sans texte (~11 130 pages à OCRer — gros chantier
Surya nocturne), 29 numériques français (extraction directe), 26-27 mixtes, 21 scans avec couche texte à
évaluer, 11 numériques arabes vocalisés (Surya + correction légère), 6 arabes non vocalisés.
**2 téléchargements Telegram tronqués** (pas de EOF) : Diwaan 1 Tayssiroul woussoul et جواهر الرسائل 2 —
à re-télécharger lors du re-export complet du canal. Corpus utile déjà riche : Jawahir al-Maani en 2
versions (éd. Skiredj 557p + autre 961p), Jawahir ar-Rasa'il vol 1, Diwans, etc.

**Tri Jamiou fait (24/12/2026)** — rapport complet `data/telegram-baye/out/jamiou-triage-rapport.md` :
les 6 volumes Jamiou (OCR Surya intégral, 164 pages dans `out/jamiouN-ocr/`) sont les **six diwans
supplémentaires** compilés en 1374H « après les cinq précédents » — corpus DISTINCT des 9 recueils du
site (ne pas confondre avec « الدواوين الست » de l'usage communautaire = les six canoniques déjà publiés).
Recoupement vérifié par n-grammes consonantiques + filtrage anti-formules (`triage_jamiou.py`) :
**aucune pièce publiée, tout est additionnel** (~106 pièces : madh, biographie versifiée du Cheikh au
vol. 2, sagesse gnomique au vol. 4, istighathas au vol. 5). Réemploi ponctuel d'hémistiches isolés =
pratique du Cheikh, pas des mêmes poèmes. Le khassida dudal « jalaa as-sudur » est une pièce
homonyme DISTINCTE, pas une couverture du vol. 3.

**Vérification numérique faite (24/12/2026)** — voir addendum du rapport. Corpus complet = **SEIZE
diwans numérotés** (réf. آفاق الشعر عند الشيخ إبراهيم انياس, 2 vol., compil. al-Muritani) : le site a
les diwans 1-9, les volumes Jamiou couvrent une partie des 10-16 (الكبريت الأحمر = 16e et dernier).
« Jamiou » = جامع جوامع الدواوين, le recueil intégral — édité en print chez Fayda Digital ; une
**traduction française print de تحفة أطايب الأنفاس existe** ; l'**app Diamiu** (Mouhammadou BA)
contient le texte TYPÉ des diwans — la numérisation communautaire existe mais est enfermée dans
l'app. Le PDF archive.org (`20200910_20200910_1741`, 47 p.) a une couche OCR charabia inutilisable.
**Pas de texte numérique libre exploitable** → décision Jamah requise : partenariat Diamiu
(recommandé) vs extraction APK vs correction de notre OCR Surya (déjà 164 pages en brut).

**Jamiou 7 identifié (24/12/2026)** — lecture directe des images, rapport addendum 2 : la série
des supplémentaires compte **SEPT diwans** extraits (ملتقط) du « Grand Diwan » (الديوان الكبير),
**3 627 vers au total** (colophon explicite). Le vol. 7 = « طبيب الأنفاس » en louange d'Ahmad
al-Tijani — extrait d'édition IMPRIMÉE typographiée (pas le manuscrit 1374H), qasidas ordonnées
par lettre de rime ; une édition print des supplémentaires circule donc dans la communauté.

**Stratégie par profil** (mesurée sur les documents réels) :

- numérique français → extraction native directe, pas d'OCR ;
- numérique arabe vocalisé propre → OCR Surya (~97-98 %) + correction légère ;
- scan orné vocalisé coloré (rihlas, Sayr al-Qalb) → Surya en brouillon (~80-90 %) + correction humaine,
  ou transcription numérique communautaire quand elle existe (la Rihla Kunâkiriya circule déjà tapée) ;
- classiques de la bibliothèque arabe (Nawawi, Bûsîrî…) → **ne jamais OCRer** : sourcer le texte numérique
  vérifié de Shamela (ex. شرح النووي على مسلم = shamela.ws book/1711, même édition que le scan reçu) ;
- édition commerciale scannée → pas de republication du scan (droits), texte numérique seulement si compatible.
- Piège : `HAMZIYA-1.pdf` = la Hamziyya **d'al-Bûsîrî** (éd. alalbait.ps), PAS de Cheikh Ibrâhîm Niass.

**OCR — décision technique** : Tesseract ne sait pas lire l'arabe vocalisé (~30-50 %, inutilisable) ; correct
uniquement sur prose moderne non vocalisée (~95 %). Kraken + modèles OpenITI/Mellon : insuffisant sur vocalisé
(et les modèles OpenITI ignorent volontairement la vocalisation — acceptable pour recherche, pas pour ces textes).
**Choisi : Surya 2.5** (VLM local via llama.cpp, GGUF ~1,4 Go, gratuit, hors ligne ; ~3-9 min/page sur CPU —
traitement par lots nocturne). Qualité mesurée : 97-98 % sur vocalisé numérique propre, erreurs surtout
systématiques (ج/ح, points, ؤ/و) donc post-correction par dictionnaire envisageable.

Setup OCR (à refaire si le venv est recréé) :
- venv `data/telegram-baye/ocr-venv` : `pip install kraken surya-ocr psutil` ;
- binaire llama.cpp `data/telegram-baye/llama-bin/llama-server.exe` (release win-cpu-x64 de ggml-org/llama.cpp) ;
- modèles OpenITI dans `data/telegram-baye/models/` (mellon_print_*.mlmodel, usage marginal) ;
- **patch Windows obligatoire** dans `ocr-venv/.../surya/inference/backends/spawn.py` : `os.WNOHANG` n'existe
  pas sous Windows — remplacer `_server_is_alive` par un test `psutil.pid_exists` (déjà patché en local) ;
- lancement : `PYTHONUTF8=1 LLAMA_CPP_BINARY=<chemin>\llama-server.exe ocr-venv/Scripts/surya_ocr.exe <image|dossier> --output_dir <out>`
  (le modèle GGUF se télécharge tout seul au premier run ; sortie results.json par blocs avec reading_order,
  labels SectionHeader/Text/ListGroup…, HTML + confiance).

**Pilote déployé (17/12/2026)** : le Duʿāʾ khatm al-Qurʾān est le premier document mené jusqu'en
production (`/bibliotheque/ouvrages/dua-khatm-al-quran`) — OCR Surya des 2 pages, correction intégrale
par relecture sur image haute résolution, segmentation en passages, translittération (simple-latin-v1
directement sur le texte vocalisé source, sans Ichkil) et traduction française automatique marquée non
relue. Les notices éditoriales de la liseuse sont personnalisables par ouvrage (`notices` dans works.ts :
index/passage/translator, par langue). Régénération des JSON : `py data/telegram-baye/gen_dua_content.py`.
Production : le vrai domaine est **sayroulabad.com** (les anciennes URL sslip.io redirigent) ; la VM de
déploiement (secrets VM_HOST/VM_USER) n'est PAS la VM itvision 52.47.120.35 accessible par ~/.ssh/utils.pem —
cette dernière n'héberge aucun conteneur jamah.

**Règle de segmentation (validée 17/12)** : passages COURTS — quelques lignes arabes maximum par
passage — pour que l'intercalage arabe/translittération/traduction reste lisible (les longs passages
du Du'a pilote, ex. la chaîne rabbana, sont la limite à ne plus dépasser ; re-segmenter le Du'a à
l'occasion). Viser 2-5 lignes ou une unité de sens complète.

**Interface de correction assistée — construite (18/12/2026)** : `data/telegram-baye/correction-studio.py`
(stdlib seul, hors git). Trois commandes :
- `py correction-studio.py prepare <docid> <results.json> [...]` : crée `out/correction/<docid>/workfile.json`
  (pages, blocs avec bbox/label/confiance, brouillon). Refuse d'écraser un workfile existant (protection
  des corrections). Les images sont retrouvées automatiquement dans `out/` par nom de clé Surya.
- `py correction-studio.py serve [port]` (8730) : édition dans le navigateur, multi-documents.
  Chaque bloc affiche son **crop d'image purement CSS** (pourcentages déduits du bbox Surya — aucun
  traitement d'image, pas besoin de PIL) ; clic sur le crop = zoom ×2 (transform, la source haute
  résolution reste nette). Statuts : brouillon / doute / relu — la validation Jamah reste externe
  (`validated` posé hors outil, conservé). Cases par bloc : « nouveau passage », « exclure » (hors-texte ;
  PageHeader/PageFooter pré-cochés). Ctrl+S ou « enregistrer » ; « enregistrer → page N+1 » enchaîne
  les pages. Avertissement avant de quitter avec des modifications non enregistrées.
- `py correction-studio.py export <docid>` : `export.json` = passages par page + stats + drapeau `ready`
  (faux tant qu'il reste des brouillons/doutes). Segmentation : bloc « nouveau passage » OU ligne vide
  dans le texte. Les blocs vides de `corrected` exportent le brouillon OCR. C'est la source des
  générateurs de contenu (successeurs de gen_dua_content.py) ; la traduction reste hors du studio.
Pièges : tester les POST arabes avec curl sous git-bash mangle l'UTF-8 (artefact terminal, le serveur
est correct) — tester en Python. Entités HTML Surya (`&lt;`) décodées au prepare. Un POST partiel
(envoyé sans les cases cochées) décoche les cases absentes du formulaire — ne jamais tester un POST
de sauvegarde sur un vrai document sans repasser derrière (le script de correction doit fixer
`newPassage` explicitement).

**Chaîne complète validée (18/12/2026)** : le Duʿāʾ al-waẓīfa est le deuxième document mené jusqu'à la
liseuse (`/bibliotheque/ouvrages/dua-al-wazifa`) — et le premier passé par le studio. Chaîne :
OCR Surya → prepare → **première passe de correction machine par relecture des images** (remplit
`corrected`, statuts laissés à `draft` : le studio suit alors la validation HUMAINE, qui passe chaque
bloc à « relu » ; le statut « doute » signale les points précis à vérifier — ex. désinences de rimes)
→ export → `gen_wazifa_content.py` (lit export.json, table FR alignée sur la segmentation — le script
refuse si le nombre de passages a changé) → JSON dans `apps/web/src/content/dua-al-wazifa/` → registre
works.ts. Convention de transcription : fidèle à l'imprimé, pas de correction grammaticale ; ponctuation
légère de l'imprimé non reprise (comme le Du'a pilote) ; vers séparés par ۞ comme le pilote.

Règles éditoriales corpus : texte OCR jamais publié brut comme référence ; le brouillon peut être indexé pour
la recherche (les vecteurs tolèrent le bruit) mais l'affichage exige la correction ; provenance traçable par
document (source Telegram, date, sha256, statut droits, statut relecture).

**Fusion Jawahir (19/12)** : les deux numérisations des extraits Benabdallah sont fusionnées dans le slug
canonique `jawahir-al-maani` — `jawahir-al-maani-extraits` supprimé (redirects permanents dans next.config.ts).
`merge_jawahir.py` (idempotent) : pages 5-155, Surya où disponible, repli Tesseract relu sinon, sections
curatées de l'ancien index ; pages 1-4 = front matter d'origine (pas de passages parallèles). **Relancer
`py merge_jawahir.py` quand le lot OCR sera complet** pour remplacer les pages de repli. Chantier ouvert :
alignement fin phrase par phrase (type minilm-dtw de l'ancien pipeline) — le pairage mise en page produit
des passages parfois longs. L'index Elasticsearch contient encore l'ancien OCR Tesseract — réindexer après
complétion. `ocr_batch.py`/`ocr_chain_watcher.py` protégés par verrous pidfile (double lancement = corruption) ;
pages incomplètes (results.json sans blocs) auto-refaites. ATTENTION : ne jamais lancer un lot OCR manuellement
en parallèle du watcher.

**Pipeline poétique diwans (20/12)** : `gen_diwan.py <ocrdir> <contentdir>` — la mise en page des éditions
numériques est uniforme : chaque bloc OCR de 2 lignes = exactement un vers (chatr1 + chatr2, rime finale) ;
SectionHeader « حرف X » = début de poème. **Aucune traduction française des diwans n'existe** (les PDF
taysir/iksir « DAWAWINOU SITTI » sont des éditions ARABES du Pr. Gane Samb sans couche texte extractible,
pas des traductions — correction d'une erreur d'analyse antérieure). Publication donc arabe + translittération,
français incrémental à venir. Diwan 2 (Iksir) publié : 286 vers/38p. diwan1 = scan ancien 1928, OCR ~70-80 %
(mauvais) — qualité inférieure aux éditions numériques diwan2/3... privilégier ces dernières.

**Queue OCR Surya (19/12)** : `ocr_chain_watcher.py` (arrière-plan) attend la fin du lot benabdallah puis
enchaîne automatiquement : ruh-adab (8p) → diwan1 (= Taisirul Wusuli.pdf, le Diwaan 1 digital étant tronqué)
→ diwan2..9 (numériques vocalisés, couche texte éclatée inutilisable) → jamiou1..6 (versions canoniques —
couche texte corrompue type "mbeugél"). Images 300 dpi dans out/<nom>-img, résultats dans out/<nom>-ocr,
tout est idempotent. ~450 pages à OCRer après benabdallah ≈ **plusieurs jours de calcul CPU** — normal.
Les Diwans sont la priorité utilisateur (œuvres majeures) ; DAWAWINOU SITTI 1-2 (fr, extraction-native)
permettront l'appariement bilingue des diwans 1-2 sans traduction machine. Étape suivante post-OCR :
segmentation POÉTIQUE (vers, pas prose) — le pipeline digital actuel est prose-only.

**Ruh al-Adab — PUBLIÉ en édition de travail (04/01)** : qasida de conseils spirituels, **108 vers**
(pas ~80), composée vers **1342H/~1924** par le jeune Cheikh (colophon : « j'étais petit au pays des
non-Arabes »). Reconstruction vers par vers par triangulation de trois témoins : scan sénégalais
(ruh-al-adab-archive.pdf, lecture visuelle directe pages 2-5 + OCR Surya brut), édition wolof mot à mot
« Firi téere ruuhul adab » (translittération latine complète et ordonnée — 669 tokens, extraite dans
out/ruh-adab-translit-seq.txt), traduction française communautaire VF1/VF2 quasi identiques (77 items,
VF2 = ROUHOULADAB-2 retenu). L'app officielle diwane.db ne contient PAS cette qasida. Données source :
out/ruh-adab-final/ruh_adab_verses.py (hors git) → générateur gen_ruh_adab.py → 12 pages thématiques
dans apps/web/src/content/ruh-al-adab/ (108 passages), enregistré dans works.ts avec avis « édition de
travail — relecture Jamah requise ». Lacunes connues du brouillon : translittération non intégrée
(champ tr vide — séquence archivée pour une passe ultérieure), quelques vers des pages 6-8 reconstruits
au mieux depuis OCR bruité (marqués implicitement par l'avis global), alignement VF parfois fusionné
(les 77 items VF couvrent 108 vers — éclatement manuel). Reste : relecture Jamah vers par vers,
intégration translittération, indexation recherche (pas encore dans le bulk ES).

**Triage Shamela des scans (19/12)** : les 15 vol. de صحيح مسلم بشرح النووي (Shamela book/1711), les
4 tomes fr de Bukhari (déjà sur le site), les ajza' coraniques (Coran déjà numérique), Hayat al-Hayawan,
Risala/al-Akhdari/tajwid Hussary (numériques existants) = **NE PAS OCR — ~7 959 pages évitées** ; restent
~2 175 pages à OCRer, toutes à forte valeur propre à la voie (Diwans, Rihlat, مجموع رحلات الشيخ 172p,
في رياض التفسير 378p, إفريقيا للإفريقيين…). À vérifier avant OCR : diwan ar-Riyahi, kashf-ul-hijab.
Variante à trancher : آفاق الشعر existe en 2 copies (424p vs 393p).
FAHAZI(HI) SALAMOUN.doc : OLE2 binaire, Word COM échoue (Open null) — conversion manuelle à demander.
Lumiere-sur-la-Tijaniyya.docx extrait (284 paragraphes) → out/lumiere-sur-la-tijaniyya.txt.

**Chantier Jawahir al-Ma'ani trad. Benabdallah (155p, en cours)** : extraits traduits par le Pr.
Benabdallah — mention explicite : Cheikh Ibrâhîm Niass a fourni le manuscrit collationné. Extraction native :
français PARFAIT mais **arabe embarqué corrompu** (glyphes mal mappés, inutilisable). Solution validée par
test : **OCR Surya des pages** (lit l'arabe correctement) + extraction native pour le français, alignement à
écrire. Lot nocturne : `py data/telegram-baye/ocr_batch.py out/benabdallah-img out/benabdallah-ocr` (rendu
300 dpi dans benabdallah-img, idempotent — **le relancer jusqu'à 155 ok** car lancé pendant le rendu).
Sortie : un sous-dossier par page avec results.json (blocks+html).

**Pipeline retenu et publié (19/12) — source unique Surya, pas d'alignement fr natif nécessaire** : Surya
lit aussi bien le français que l'arabe, et l'ordre de lecture alterne naturellement citation arabe →
traduction française : le document s'auto-traduit, aucune traduction machine requise. `gen_benabdallah.py`
[--pages=A-B] : blocs triés par reading_order (PageFooter exclus), classement AR/FR par bloc, appariement
par groupes consécutifs — les SectionHeader ne cassent PAS les paires (titres bilingues intercalés).
**Liseuse patchée : les passages monolingues (fr ou ar seul) s'affichent** (pages 30+ : longs paragraphes
français sans citation). Regénérer avec `--pages=1-155` quand l'OCR sera complet puis porter meta.pages de
works.ts à 155. Publié en intermédiaire : 97 pages, ~292 passages, notices « OCR en cours de relecture ».

**Arabe vocalisé de l'édition Skiredj (28/12) — l'OCR non vocalisé est REMPLACÉ** : le PDF numérique
arabophone 961p (`inbox/jawahir-al-maani (1).pdf`, sha256 d57214a8…, texte embarqué vocalisé mais en
ordre visuel avec glyphes propriétaires) est la source de l'arabe des 375 passages. Chaîne (tout dans
`data/telegram-baye/`, hors git) : extraction caractère par caractère PyMuPDF rawdict → alignement mot
à mot `align_jawahir_vocalise.py` (squelettes sans voyelles, rapidfuzz, cache dans out/jawahir-vocalise/align.json)
→ `build_jawahir_vocalise.py` (~12 s : rendu continu de l'édition, ellipses aux frontières de suites,
citations coraniques prises dans le texte de référence du site — scan filtré par longueur de squelette,
jamais par position du premier mot : les tokens fusionnés uthmaniques type يَٰٓأَيُّهَا cassent ce préfiltre —
formules صلعم/رضي الله عنه vocalisées, 4 corrections manuelles dans PATCHES) → `apply_jawahir_vocalise.py`
(réécrit les JSON, translittération simple-latin régénérée — fini Ichkil). **Instantanés immuables** :
`out/jawahir-vocalise/original/` = l'OCR d'origine extrait de git (commit 87a392b) — build/apply lisent
TOUJOURS les instantanés, jamais les pages web réécrites (sinon boucle de rétroaction). Recherche réindexée
(155 docs yawahir-maani, text_tr ajouté). Reste pour la relecture Jamah : ~500 mots marginaux écartés et
variantes manuscrit/édition consignés dans `out/jawahir-vocalise/rapport.json` ; artefacts connus de la
translittération simple (لا non vocalisé → « l »). Pièges d'extraction du PDF : doublons de gras simulé à
dédupliquer, ligatures shadda mappées à la main, ordre RTL à inverser par ligne, voyelles orphelines en
tête de mot à supprimer — et attention aux octaux Python : `'\1'` = chr(1), le remplacement re.sub exige `r'\1'`.

**Pipeline documents numériques natifs (19/12/2026)** : `data/telegram-baye/digital_pipeline.py` —
`extract <docid> <pdf> [en-têtes à retirer]` (pdftotext page par page, flux aplati car les PDF communautaires
justifiés cassent les lignes, segmentation aux fins de phrases ~350 car max) → `skeleton` (translations.json
aligné) → remplissage `tgt` dans la langue opposée → `gen` (JSON liseuse, même contrat que le wazifa ;
passage fr→ar ou ar→fr selon la langue détectée, translittération auto de l'arabe). Les corruptions
d'extraction (en-têtes éclatés mot à mot dans le flux) se corrigent dans le workfile — documenter dans le
script de remplissage (ex. fill_katmiya.py). Pilote publié : **Laylatoul Katmiya** (5p, français → traduction
arabe), premier document fr→ar de la chaîne. Reste à brancher une traduction automatique de masse
(argostranslate ou autre) pour les gros volumes — les traductions pilotes sont rédigées, non relues.

## Audio coranique français (pipeline local, 29/12/2026)

Corpus en cours de production dans `data/coran-audio-fr/` (hors git — données massives).
Chaîne idempotente : probes whisper (`probe_all.py`, cache `out/probe-NNN.json`) → raffinement
→ découpe → audit des fichiers → envoi production, pilotée par `produce_all.py` qui attend
les 114 probes puis enchaîne tout seul. **Relance après reboot/crash** (processus tués avec
la machine) — PowerShell, une ligne par pilote :
```
Start-Process pythonw -ArgumentList '-X','utf8','data\coran-audio-fr\probe_all.py' -WorkingDirectory 'D:\jamah-site' -RedirectStandardOutput 'D:\jamah-site\data\coran-audio-fr\out\probe-driver.log' -RedirectStandardError 'D:\jamah-site\data\coran-audio-fr\out\probe-driver.err' -WindowStyle Hidden
Start-Process pythonw -ArgumentList '-X','utf8','data\coran-audio-fr\produce_all.py' -WorkingDirectory 'D:\jamah-site' -RedirectStandardOutput 'D:\jamah-site\data\coran-audio-fr\out\produce.log' -RedirectStandardError 'D:\jamah-site\data\coran-audio-fr\out\produce.err' -WindowStyle Hidden
```
**Ne jamais lancer via `cmd /c start` avec python.exe** : les consoles fermées en fin de session
envoient un window-CLOSE event qui aborte le runtime Fortran d'OpenMP — tout meurt en silence.
pythonw n'a pas de console, il est insensible. cpu_threads=1 partout (4 coeurs physiques,
7-8 workers — le parallélisme vient des workers, pas des threads internes).
Production : fichiers servis sur `/audio-fr/{global}.mp3` (Caddy `/srv/audio-fr`, hôte
`/opt/jamah/data/audio-fr`) — envoi `data/coran-audio-fr/upload.sh` (rsync direct).
Attribution dans les crédits du site : Houdhaifi/Leclerc, traduction Hamidullah KFQC.

## Vocabulaire coranique (dans /memorisation)

- Lecture par juz : `src/content/quran/juz.json` (30 ajza, régénéré par `node apps/web/scripts/build-juz.mjs`,
  invariant 6236 versets) ; route `islam/coran/juz/[juz]`, lecteur multi-sourates (`surahHeadings`).
  Récitateurs dans `audio.ts` : débit propre par récitateur (Sudais = 192 kbps, absent du 128 du CDN).
  Le débordement horizontal à 1280–1400px vient de l'en-tête du site — préexistant, chantier séparé.

- Deck = top 300 formes bare par fréquence (`src/content/quran/vocabulary.json`, ~51,5 % du texte), régénéré
  par `node apps/web/scripts/build-vocabulary.mjs`. Forme bare = lettres seules (désinences fusionnées,
  signes coraniques U+06D6–U+06ED retirés même attachés, alif wasla U+0671 normalisé) — la même normalisation
  vit dans `src/lib/hifz/vocabulary.ts` (`bareForm`) et l'invariant est testé sur tout le deck.
- Gloses fr/en : couche éditoriale validable `src/content/vocabulary-glossary.ts` (rédaction arabe → français,
  pas de machine ; la traduction mot à mot du corpus Quran.com n'existe qu'en anglais). Toute entrée manquante
  casse le test — ne jamais retirer de clé.
- Rotation SRS : magasin `vocab` d'IndexedDB (DB version 2), même calendrier INTERVALS que les versets.
  Introduction par ordre de fréquence, sauf les mots croisés dans les versets mémorisés qui passent devant ;
  ancre = premier verset connu contenant le mot, sinon première occurrence du Coran.
- Heredocs Windows : les antislashs et l'arabe littéral sont mangés par git-bash — écrire les fichiers avec
  l'outil write ou des scripts Python en échappements unicode.

## Synchronisation CMS -> recherche

`services/search/indexing/sync_cms.py` (stdlib, autonome) : videos publiees + transcriptions publiees
vers l'index, suppressions reconstruites sans etat par les kinds exclusifs au CMS (video/page/document/poem —
le prefixe sur `_id` est refuse par ES). Tourne dans le conteneur search par SSH a la fin du workflow
quotidien import-youtube ; le script est rsynche a chaque deploiement dans /opt/jamah. Execution manuelle :
`docker cp` le script dans jamah-search-1 puis `docker exec -e DIRECTUS_URL=http://directus:8055 ...`.
Une video validee dans Directus devient cherchable au passage suivant ; repassee brouillon, elle est retiree.

## Lecteur Jawahir et import YouTube

- `src/content/jawahir/` : les 155 pages bilingues (un JSON par page + index), extraites de
  `data/yawahir-al-maani/out/documents-bilingual.json` — regenerer depuis la pipeline OCR si relecture.
  Lecteur `/bibliotheque/ouvrages/jawahir-al-maani/[page]` : francais natif fidele, arabe OCR avec
  mention visible « en cours de relecture » — ne jamais retirer la mention avant validation Jamah.
  Les passages intercales portent aussi `tr` : translitteration latine simplifiee generee hors ligne
  (Ichkil v0.3 vocalise l'OCR, puis `indexing/arabic_transliteration.py`). C'est une aide automatique
  signalee « a verifier », pas une edition validee ; ne jamais l'appliquer au Coran deja vocalise.
  Regeneration : installer `services/search/requirements-transliteration.txt` dans un venv de corpus,
  puis `PYTHONPATH=services/search python services/search/indexing/add_jawahir_transliteration.py --check`.
  La recherche lie les passages `yawahir-maani:pNNN` a leur page (`deriveReadingTarget` dans search.ts).
- `cms/scripts/import-youtube.mjs` : flux RSS de la chaine (15 dernieres) → videos en brouillon,
  idempotent (cle youtube_id), decode les entites XML, resynchronise titre/description youtube a chaque
  passage (champs youtube = synchronises, jamais editoriaux). Tourne chaque jour via
  `.github/workflows/import-youtube.yml` (secret d'environnement `DIRECTUS_TOKEN` = jeton statique du
  compte admin, cree par SQL sur la VM — rotation : meme procedure, mettre a jour le secret).

## Progression de lecture (khatma)

Distincte de la memorisation : marque-page automatique au defilement + hizbs marques lus,
localStorage `jamah-quran-reading` (`src/lib/quran/reading-progress.ts`, store useSyncExternalStore
avec instantane serveur vide — les composants n'affichent l'etat qu'apres hydratation).
`src/lib/quran/hizb.ts` + `src/content/quran/hizb.json` : les 60 hizbs, bornes validees croisees
avec le corpus local (metadonnees hizbQuarter d'alquran.cloud). Un juz est lu quand ses deux hizbs
le sont. Le medaillon de hizb du lecteur suit la meme convention que le signe U+06DE du texte :
le verset qui porte la marque clot le quart, le hizb suivant commence au verset d'apres.
Composants : `quran-reading-status.tsx` (reprise + progression, index Coran), `juz-grid.tsx`
(badges), `juz-completion.tsx` (puces hizb 1/2 de la page juz). Le suivi de position du lecteur
(`bookmarkContext`) mesure les positions une fois puis dichotomie — jamais de getBoundingClientRect
en boucle au scroll. À l'ouverture directe d'une sourate/juz sans hash ni `passage`, le lecteur
restaure automatiquement le marque-page si son verset appartient au passage affiché
(`bookmarkInPassage`) ; une cible explicite garde toujours la priorité.

## Style calligraphique coranique

Selecteur dans la barre d'ecoute du lecteur Coran (naskh par defaut / amiri / maghribi), persistant
(`jamah-quran-font` dans localStorage). `quran-reader.tsx` pose la variable `--quran-active-font` sur sa
racine ; `.quran-ar` dans globals.css l'applique en `!important` aux textes arabes (versets, bismillah,
noms de sourates). Maghribi = Bouazzi Maghribi (OFL, `public/fonts/` avec sa licence, @font-face manuel) :
il ne couvre pas les signes coraniques d'annotation U+06D6-U+06ED — repli voulu sur Amiri Quran dans la
cascade de la variable. Amiri Quran charge a part (`next/font/google`, layout) — les deux variantes Amiri
coexistent sans conflit.

## Guide des rédacteurs
- `apps/web/src/content/guide-redaction.md` (non technique), publié tel quel sur `/fr/guide-redaction` (hors menu,
  `noindex`, rendu par `src/lib/markdown.ts` : tableaux, code, ancres GitHub). Toute évolution visible dans Directus ou sur le site (collection, champ,
  rôle, extension, affichage d'un contenu) met à jour le chapitre concerné, la section « Fonctionnalités à venir »
  et le « Journal des mises à jour ».

## Règles éditoriales
- Ne jamais inventer citations, dates, biographies, références. Démo = « FICTIF ».
- Pages provisoires : `noindex`, hors sitemap.
- Nom : **Jamah Sayroul Abad** (confirmé). Graphie arabe encore « سير العبيد » : à confirmer par la Jamah avant de la changer.
- Chaîne YouTube officielle : SAYROUL ABAD, `UCaUPqk9qgC9tkh16mZF6OCQ` (flux RSS sans clé : 15 dernières vidéos).
  Vidéos polémiques (débats) : publication uniquement après validation de la Jamah.

## État au 10/11/2026 (reprise)

Commit `4155974` (transféré par `jamah.bundle` faute d'accès GitHub sur le poste d'origine, sans Node ni Docker).
Fait :
- rubrique **Awliyâ’** (`awliya`, 6 sous-rubriques) ajoutée au menu, FR/AR, spec éditoriale, image `manuscrit` ;
- renommage Sayroul Eubeud → Sayroul Abad ; relecture : pluriels du compte à rebours (`Intl.PluralRules`, mêmes clés FR/AR),
  suppression de « † » (→ « m. 1975 » / « ت 1975م »), « la Fayḍa » au féminin, phrase arabe des Gamouwaat ;
- design : `--radius-card` 1.5rem, `rounded-panel`, `shadow-soft`, sections de l'accueil en panneaux arrondis, titres en sans-serif ;
- `services/search` : `normalize.py`, `fusion.py`, `index_schema.py`, `embeddings.py`, `engine.py`, `models.py`, API
  `/v1/search`, `/v1/suggest`, `/v1/admin/setup`, `POST|DELETE /v1/documents` (Bearer `SEARCH_INDEX_TOKEN`) — 11 tests verts ;
- page `bibliotheque/recherche` branchée sur le service (`src/lib/search.ts` + `search.test.ts`) ;
- `docs/feuille-de-route.md` mis à jour (décision du 10/11/2026).

**Non vérifié** (pas de Node sur le poste d'origine) : lint, typecheck, vitest, build, rendu visuel. À faire en premier :
1. `cd apps/web && npm ci && npm run lint && npm run typecheck && npm test && npm run build` ; corriger ce qui casse.
2. Vérifier à l'écran : menu desktop à 8 entrées (1280 px, FR et AR), tiroir mobile, nouveau style arrondi.
3. `cp .env.example .env && docker compose up -d postgres directus elasticsearch search`, puis
   `curl -X POST -H "Authorization: Bearer $SEARCH_INDEX_TOKEN" localhost:8000/v1/admin/setup` et un essai d'indexation.

## Contenu géré par Directus (fait, non commité au départ, non vérifié par npm)

- Modèle : `cms/scripts/bootstrap.mjs` (idempotent) ; import initial : `cms/scripts/seed.mjs` ; tableaux Insights :
  `cms/scripts/dashboards.mjs` (`DASHBOARDS_REFRESH=1` pour recréer) ; `docker compose run --rm cms-setup`.
  Nouvelle collection ou nouveau champ de statut/droits : penser aux panneaux de `dashboards.mjs`.
  Guide éditeur : `cms/README.md`.
- Champs localisés `<champ>_fr` / `<champ>_ar` / `<champ>_en`. Champ CMS vide = valeur par défaut (dictionnaires `src/i18n`,
  images locales) ; dans les listes CMS (cartes, rendez-vous), l'anglais vide reprend le français (`pickItem`).
- Langues du site : `fr`, `ar`, `en` (`src/i18n/config.ts` : `locales`, `localeNames`, `intlLocale`, `ogLocales`).
  Dictionnaire anglais `en.ts` provisoire, à relire. Ajouter une langue = config + dictionnaire + `F.i18n` du bootstrap.
- Lecture : `src/lib/cms.ts` (rôle Public, `revalidate: 300`, tag `cms`) ; `src/content/site-content.ts` (accueil, réglages,
  images, couvertures, pages publiées) ; `src/content/cms-pages.ts` (rubriques, documents, vidéos).
  Erreur CMS : au build avertissement + repli ; à l'exécution exception (l'ISR garde la dernière page valide).
- Fichiers servis par `/cms-assets/<uuid>` (uniquement `is_public`). Régénération : `POST /api/revalidate` (Bearer `REVALIDATE_TOKEN`).
- Une rubrique est « publiée » (indexable, sitemap) seulement si son corps existe dans la langue.
- Vérifié sur ce poste avec le Node embarqué de VS Code (harnais hors dépôt) : tests vitest du dossier `src` et scripts CMS
  contre un faux Directus. **Non vérifié** : `npm run lint/typecheck/build`, Directus 11 réel (nom de la politique Public,
  flow `request` vers un hôte interne), rendu visuel.

- Transcription : collection `transcriptions` (une par vidéo, `segments` JSON `{start, end, original, fr, ar, en, note}` en
  secondes) éditée par l'extension sans build `cms/extensions/jamah-transcription` (lecteur YouTube via postMessage, ou
  fichier `videos.media_file`). CSP Directus : `frame-src` youtube-nocookie dans le compose. Pas encore affichée sur le site.
- Traduction de textes : collection `text_translations` (`segments` JSON `{original, fr, ar, en, note, reviewed: {fr, ar, en}}`),
  extension sans build `cms/extensions/jamah-text-translation` (aperçu PDF / image de `source_file` ou du fichier du
  `document` lié, import par paragraphes, case « Relu » par langue, remise à zéro si la traduction change). Pas d'édition
  simultanée dans Directus 11.5 (dernier enregistrement gagnant, révisions conservées). Pas encore affichée sur le site.
- `bootstrap.mjs` complète les droits de lecture Public existants avec les champs ajoutés (ex. `_en`) ; `seed.mjs`
  renseigne `_en` des fiches existantes dont le français est celui du dictionnaire.
- Transfert entre postes : `git bundle` (pas de push depuis ce poste).

Suite (dans l'ordre) — direction du site validée le 13/11/2026 ; la recherche est reportée en 2e partie :
1. Valider sur une machine avec Node/Docker : `npm ci && npm run lint && npm run typecheck && npm test && npm run build`,
   puis `docker compose up -d` + `cms-setup`, publication d'une page test, vérification du flow, essai de l'interface
   de transcription (YouTube et fichier).
2. Extraits commentés : collection `excerpts` (vidéo, début/fin, commentaire FR/AR/EN) et affichage des transcriptions
   et traductions de textes publiées (lecteur côte à côte public).
3. Import YouTube : flux RSS de la chaîne → vidéos en `draft` ; clé YouTube Data API plus tard pour l'historique complet.
4. sufi-knowledge : réactiver le cluster Atlas, commiter ses 217 modifications, `tools/inventory-mongo`, migration ponctuelle
   des documents utiles en `draft` (droits vérifiés) ; porter citations, découpage, lecteur comparatif, apprentissage des poèmes.
5. Déploiement (VM AWS unique 4 Go, décision du 13/11/2026) : `deploy/compose.prod.yml` (Caddy HTTPS, site, Directus,
   Postgres ; recherche en profil `search`), `deploy/setup-vm.sh` (préparation unique), `.github/workflows/deploy.yml`
   (CI verte → image GHCR → rsync + `docker compose up` par SSH). `apps/web/deploy/deploy.sh` reste l'ancienne voie (VM partagée).
   Première mise en service : `docker compose -f deploy/compose.prod.yml --env-file .env --profile tools run --rm cms-setup`.
   **`/opt/jamah/.env` est réécrit à chaque déploiement** depuis l'environnement GitHub `production` (liste en tête de
   `deploy.yml`, référence `deploy/prod.env.example`) : ne jamais l'éditer sur la VM. Changer une valeur =
   `gh secret set X -e production` / `gh variable set X -e production` puis `gh workflow run Deploy`.
   `SITE_DOMAIN` est déduit de la variable `SITE_URL` (aussi figée dans l'image). `POSTGRES_PASSWORD` et
   `DIRECTUS_ADMIN_PASSWORD` ne sont lus qu'à l'initialisation : les changer ensuite exige `ALTER USER` / Directus.
   Courriels Directus (invitations, mot de passe oublié) : SMTP Brevo, secret `EMAIL_SMTP_PASSWORD` + variables
   `EMAIL_SMTP_USER`, `EMAIL_FROM` (adresse **seule**, `no-reply@sayroulabad.com` : un « Nom <adresse> » est refusé par
   Brevo, « 451 Invalid from ») ; le nom affiché est le nom du projet Directus (`bootstrap.mjs`). Sans eux, aucun courriel.
   VM jamah (28 Go) : les images Docker s'accumulent à chaque déploiement — `deploy.yml` purge avec `-af` après succès ; si « no space left on device » : `docker image prune -af` sur la VM puis relancer.
   VM jamah : `ubuntu@35.180.202.239`, clé `D:\itvision\utils.pem` (empreinte : variable `VM_KNOWN_HOSTS`).
   Domaine (16/11/2026) : `sayroulabad.com` (DNS OVH : `@`, `www`, `cms` en A vers la VM ; enregistrements Brevo DKIM/DMARC).
   Site `https://sayroulabad.com` (`www` redirigé), CMS `https://cms.sayroulabad.com` ; les anciennes adresses sslip.io
   sont redirigées (variables `LEGACY_SITE_DOMAIN` / `LEGACY_CMS_DOMAIN`).
6. Retirer `feed.tmp.xml` de la racine (fichier temporaire commité par erreur).
7. 2e partie : recherche (indexation depuis Directus par flow → `POST /v1/documents`, transcriptions incluses ; ajouter
   l'anglais aux analyseurs de `services/search`).

À obtenir de la Jamah : graphie arabe du nom, présentation de la Jamah, contact, présentation validée de Cheikh Ousmane Mbow
et portrait (avec accord), réponses au dossier biographique §5, photos (auteur, date, accord), premiers écrits de Cheikh
Ousmane Mbow (Word d'origine + droits), choix des vidéos publiables.

## Transcription wolof assistee (15/12/2026)

- Modele ASR : utachicodes/dikkte-wolof-asr (whisper-small fine-tune wolof), converti ctranslate2 int8,
  heberge en asset de la release GitHub wolof-asr-v1 (dikkte-ct2.tar.gz, 212 Mo) — HF instable sans compte.
- Pipeline : cms/scripts/transcribe-wolof.py (faster-whisper + yt-dlp + av, pas de torch) — audio YouTube
  bestaudio, decode PyAV (jamais decode_audio de faster-whisper : incompatible av>=15), VAD + word_timestamps,
  resegmentation ~12s sur pauses > 0,6s, pousse en draft dans transcriptions (lie par youtube_id). Jamais de
  remplacement d une transcription published. --missing traite toutes les videos sans transcription.
- Workflow transcribe-wolof.yml : apres chaque import YouTube ou manuel, matrice une video par job. Runner
  2 coeurs ~ 1x temps reel — preferer le lot initial en local pour economiser les minutes CI.
- Pieges : /tmp MSYS non resolu par Python natif ; np.concatenate en boucle = quadratique ; HF xet bloque ->
  curl -C - direct ; champ title (pas title_fr) sur videos — Directus 403 pour champ inexistant dans fields.

### Comparatif Kiriku V2 vs small (mesuré 31/12/2026, waxtanu Cheikh Ousmane xLYSCS9Chdw)

- **M-Kiriku-ASR-V2** (AIHubSN, Apache-2.0, whisper-large-v3 + LoRA fusionné, wolof/pulaar/sérère) :
  conversion ct2 int8 OK — exige `preprocessor_config.json` copié dans le dossier ct2 (128 bandes mel,
  sinon « Invalid input features shape ») ; forcer `language='sn'` (code shona détourné = wolof, `ln` = pulaar,
  `yo` = sérère — whisper n'a pas de token wolof ; sans ça il hallucine de la TRADUCTION anglaise).
- **Limite dure : clips ≤ 30 s** — entraîné sur segments courts, il s'effondre au-delà au lieu d'avancer
  (« trous » de minutes en transcription continue, avec ou sans vad_filter). En long format il EXIGE
  un chunking externe (tranches de 20-25 s sur pauses) — la zone test 169→214 s, vide en continu,
  devient dense quand elle est transcrite isolément.
- **Qualité** : vocabulaire religieux arabe nettement plus fidèle (« haqiqatu » correct vs « xaqyatu »
  pour le small) ; zéro caractère parasite (CJK/anglais) ; orthographe mêlant parfois ɓ/ɗ pulaar
  (à normaliser en post-traitement). Coût : ~3,5× le temps réel sur 4 cœurs CPU int8 (vs ~0,8× pour small).
- **Le small en config production** (beam 1 + no_repeat_ngram_size=3 + repetition_penalty=1.2) :
  zéro parasite, zéro boucle, couverture complète — les boucles et mots étrangers observés en beam 5
  sont un artefact de décodage, pas du modèle. Ne jamais évaluer le small hors config production.
- Banc Kiriku-ASR-Eval : leurs WER publiés (19,6 % in-domain wolof) ne sont PAS reproduits en ct2 int8
  sur échantillon aléatoire (~40 % WER corpus, métrique jiwer officielle recalculée) — leur in-domain
  est optimiste par construction (mêmes locuteurs qu'à l'entraînement) ; leur protocole exact :
  greedy fp16, max_new_tokens=440, no timestamps, chunking 30 s/5 s de recouvrement, WER corpus jiwer.
  Artefacts du test dans `data/kiriku-test/` (hors git) — extrait10.wav + comparaison-prod.txt.

## Worker de transcription wolof piloté depuis le CMS (31/12/2026)

- **Usage côté admin** : créer une transcription en BROUILLON avec segments VIDES liée à une vidéo
  = demande de transcription. Le worker local (`cms/scripts/wolof-worker.py`, lancé au démarrage Windows
  via `jamah-wolof-worker.bat` dans Startup) la détecte en 2-3 min, télécharge l'audio (IP résidentielle —
  YouTube refuse les datacenters), transcrit avec Kiriku et remplit les segments. L'item reste en brouillon :
  la relecture humaine décide de la publication. Échec : message dans le champ notes ; ré-enregistrer
  l'item relance une tentative (date_updated change). 3 échecs max sans réédition.
- **Architecture imposée** : ni la VM ni la CI ne peuvent télécharger YouTube (blocage datacenter documenté) —
  le worker tourne sur la machine locale ASUS, jeton statique dans `data/wolof-worker/.token` (hors git,
  jeton du compte admin Directus — récupérable en base : directus_users.token).
- **Moteur par défaut : Kiriku** (`transcribe-kiriku.py` — chunking grille complète ≤27 s à coupes sur pauses,
  normalisation ɓ/ɗ/ƴ, checkpointing jsonl par tranche). `WOLOF_ENGINE=small` pour l'ancien pipeline.
  Le mode non-shardé transcrit et pousse en un processus (~3,5× le temps réel sur cette machine —
  une vidéo de 2 h = ~7 h de calcul, préférer la nuit). Le sharding manuel (`--shard=k/n` + `--merge`)
  divise le délai en parallélisant, utilisé pour la première transcription (waxtanu Cheikh Ousmane,
  xLYSCS9Chdw, 121 min — 412 tranches, item 15). Reprise anti-reboot : `reprise-shards.ps1` +
  `jamah-shards-resume.bat` dans Startup (idempotent, ne relance que si checkpoints incomplets).
- **Premier résultat validé** : transcription 15 — 412 segments couvrant 121,5 min, zéro tranche vide.

## Boucle d apprentissage transcription wolof

- Original machine preserve en DOUBLE (31/12/2026) : revisions Directus + cle `machine` stockee dans chaque
  segment par transcribe-kiriku.py — la cle survit a la relecture, les recoltes futures n'ont plus besoin
  des checkpoints locaux.
- Premiere recolte faite (31/12) sur les corrections 8:30-11:30 du waxtanu — outil `cms/scripts/harvest-wolof-corrections.py`.
  Arbitrages orthographiques du user (31/12, suite a la transcription de reference Lia/Google zone 8:00-14:16,
  qualite tres superieure — arabe vocalise scientifique, wolof standard) : **yAllah** garde (pas yàlla),
  **Baye** garde (pas Baay), mais **Seex** (pas Cheikh) et **Tijaan** (pas Tijan) adoptes.
  Lexique v4 (23 entrees) : yalla→yAllah, baay/baayi→Baye, tiyan/tiyanii→Tijaan, cheikh→Seex,
  fatou→fathou (habitude user — Lia ecrit fatxu, non adopte), reef→aarif, kamal→xamal,
  5 formes machine de Yonent→« Yonentu ﷺ » (salawat automatique), respellings systematiques :
  addina→àdduna, xadaraa→xadara, aliou→aliyu, ñeewa→ñëw, rek→rekk, borom→boroom, senegal→Senegaal,
  medina→Madiina. Exclus prudemment (contextuels/dangereux en global) : mu/mo→moo, mi→mu, bo→boo,
  ne→nee, na→nak, si→ci, ta→te, utu→wuutu, tas→tass, ndemee→demee.
  Application retroactive SECURISEE : `py cms/scripts/apply-lexicon-retro.py <item>` — chaine de versions
  v1..v4 connue, jamais aveugle. Formes reperees non encore au lexique (prochaine recolte) : yenantu, seertiyaan.
- **REGLE DE SECURITE apres incident du 31/12** : une passe de lexique retroactive ne doit JAMAIS reecrire
  un segment aveuglement. Condition stricte : original == machine brut OU original == machine+une version
  connue du lexique (chaîne exacte) — sinon c'est une correction humaine, INTOUCHABLE. Une passe aveugle
  a ecrase 14 corrections (restaurees depuis la sauvegarde locale + revisions) — ne jamais recommencer.
  Toujours sauvegarder les segments localement avant toute passe massive.
- Application : deja en place dans transcribe-wolof.py (charger_lexique/appliquer_lexique, frontieres de mots,
  casse preservee). Levier initial_prompt mesure (24/12/2026) — harnais `cms/scripts/mesure-wolof-prompt.py`,
  temoin mk3Hqw7Pj4Y fenetre 60-540s, artefacts `data/telegram-baye/out/wolof-mesure/` : **pas de benefice,
  NE PAS ACTIVER** — taux de formes dictionnaire quasi identique (29,9 % vs 30,5 %, non significatif),
  confiance DEGRADEE (logprob moyen -0,54 -> -0,60, p10 -0,69 -> -0,81), pas d'echo du prompt dans le texte.
  Le levier reste cable (WOLOF_INITIAL_PROMPT, defaut off) pour re-test futur avec reference humaine corrigee
  ou meilleure phrase socle ; la voie utile reste la boucle lexique post-hoc alimentee par les relectures.
  yt-dlp : la rotation de clients ne suffit plus (SABR/403) — **mettre a jour yt-dlp** (2026.12.12 resout) ;
  fine-tuning LoRA si plusieurs heures de segments corriges s accumulent (GPU requis).
- yt-dlp : rotation de clients tv_embedded/android/web necessaire meme en residentiel (echecs intermittents
  du client par defaut) ; telechargement impossible depuis CI/VM (blocage bot YouTube datacenter).

## Liseuse d'ouvrages (15/12/2026)

- Registre `apps/web/src/content/works.ts` — un ouvrage = slug + meta + loadIndex/loadPage. Routes dynamiques
  `/bibliotheque/ouvrages` (catalogue), `/[work]` (accueil ouvrage), `/[work]/[page]` (lecture). Le registre couvre
  notamment Jawahir, les duʿāʾ et les diwans ; tout futur texte structuré le rejoint avec le même contrat.
- Visibilité des ouvrages : collection Directus `ouvrages_visibilite` (sans workflow — le rôle Public lit toutes les
  lignes ; `note` reste interne), fusionnée au drapeau git `published` par `src/lib/works-visibility.ts`. `getWork` est
  seulement une recherche brute dans le registre ; catalogue et lecture doivent passer par `getVisibleWorks()` /
  `isWorkVisibleNow()` pour respecter les bascules CMS dans les deux sens.
- `src/components/work-reader.tsx` : sommaire latéral persistant desktop / tiroir mobile, barre de progression,
  marque-page par page. `work-index-client.tsx` : reprise + marque-pages sur l'accueil de l'ouvrage.
- `src/lib/works/progress.ts` : position auto, marque-pages, pages vues — localStorage `jamah-work-reading:<slug>`,
  pattern useSyncExternalStore identique à la lecture coranique.
- Passages bilingues intercalés : couche optionnelle `passages`/`passagesMethod` de chaque JSON Jawahir,
  générée par `services/search/indexing/align_jawahir_interleaving.py` (MiniLM ONNX + alignement monotone DTW,
  corpus parallèle à partir de la page 5). C'est une aide à la lecture automatisée, signalée comme en cours
  de validation ; ne pas la présenter comme une correspondance éditoriale. Les pages 1–4 et tout corpus sans
  cette couche retombent sur les deux blocs arabe/français. Invariants dans `src/content/jawahir.test.ts`.
- La redirection legacy `/bibliotheque/ouvrages → /documents` a été RETIRÉE de next.config.ts (elle masquait
  le catalogue). Attention aux types générés `.next/types` obsolètes après suppression de routes : les effacer.
- Correspondance (vers de Baye ↔ commentaires Cheikh Ousmane ↔ Coran/hadith) : conception dans
  docs/feuille-de-route.md section « la correspondance » — passages ancrés, liens typés validés, commentaires
  horodatés dans les vidéos transcrites, panneau de marge dans la liseuse, mémorisation via hifz `kind: 'poem'`.
