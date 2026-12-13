# Coran — sources et licence de l'instantané `quran-v1.json`

## Contenu

- **Texte arabe** : édition `quran-uthmani` via l'API AlQuran Cloud (texte outhmani Hafs).
  Le texte arabe du Coran est dans le domaine public.
- **Traduction française** : édition `fr.hamidullah` via l'API AlQuran Cloud
  (traduction de Muhammad Hamidullah).
- **Noms de sourates francisés** : API QuranEnc (`sowar_names`, iso `fr`).

## Statut de licence — décision éditoriale documentée

La traduction Hamidullah est distribuée par Tanzil et AlQuran Cloud. Les conditions
Tanzil indiquent : traductions réservées à un usage **non commercial** ; au-delà,
permission du traducteur ou de l'éditeur requise. Muhammad Hamidullah étant décédé en
2002, le droit d'auteur français couvre encore formellement l'œuvre.

Décision prise (usage associatif et religieux non commercial de la Jamah) :
indexer cette traduction **avec attribution** (lien vers Tanzil/AlQuran Cloud),
en acceptant le risque documenté. QuranEnc prépare une version de la traduction
Hamidullah révisée et validée sous la supervision du centre Rawwâd : dès sa
publication avec licence de republication explicite, elle devra remplacer ou
compléter cet instantané.

Alternative déjà disponible en licence claire (QuranEnc, republication autorisée) :
traduction **Rachid Maach** (`french_rashid`) ou **Centre International Nûr**
(`french_montada`) — à privilégier si une exploitation commerciale ou une exigence
de conformité stricte devait apparaître.

## Attribution à afficher

> Traduction française du sens des versets : Muhammad Hamidullah,
> source Tanzil / AlQuran Cloud (usage non commercial).

## Translittération mot à mot (mémorisation)

- **Translittération alignée par mot** (`trw` dans `apps/web/src/content/quran/surah-N.json`) :
  API Quran.com v4 (`words[].transliteration`), même édition outhmani Hafs que le texte arabe.
  Translittération de récitation (élisions des wasla reflétées), usage non commercial avec attribution.
  Régénération : `node apps/web/scripts/fetch-word-transliteration.mjs` (aligne 6235/6236 versets ;
  seul 37:130 diverge éditorialement et garde le repli proportionnel).
