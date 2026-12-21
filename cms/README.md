# CMS - Directus

Directus gère tout le contenu du site : textes de l'accueil, coordonnées, pages de rubriques (FR/AR/EN), images et
crédits, galerie, rendez-vous, vidéos, documents, visibilité des ouvrages de la liseuse. Les données sont dans PostgreSQL.

- Guide des rédacteurs (non technique) : `apps/web/src/content/guide-redaction.md`, en ligne sur `/fr/guide-redaction`.
- Interface : http://localhost:8055 (identifiants : `DIRECTUS_ADMIN_EMAIL` / `DIRECTUS_ADMIN_PASSWORD` du `.env`).
- `extensions/` : extensions Directus éventuelles (montées dans le conteneur).
- `scripts/` : initialisation du modèle et import des contenus actuels du site.

## Mise en place (une fois, puis à chaque évolution du modèle)

```sh
cp .env.example .env            # renseigner les secrets, dont REVALIDATE_TOKEN (openssl rand -hex 32)
docker compose up -d postgres directus web
docker compose run --rm cms-setup
```

`cms-setup` lance `bootstrap.mjs`, `seed.mjs` puis `dashboards.mjs`. Tous sont idempotents : relancer ne remplace rien.

- `dashboards.mjs` : tableaux Insights « À traiter », « Avancement du site », « Droits et images » (lecture accordée aux
  rôles Rédacteur et Relecteur par `bootstrap.mjs`). Un tableau existant n'est pas modifié ; `DASHBOARDS_REFRESH=1`
  recrée ses panneaux (perd les ajustements faits à la main). Le script interroge ensuite chaque panneau.

- `bootstrap.mjs` : collections et champs, champs de crédit sur les fichiers, droits du rôle Public (lecture des seules
  fiches publiées — exception technique : toutes les lignes de `ouvrages_visibilite`, limitées aux champs publics — et des
  seuls fichiers « Visible sur le site »), rôles Rédacteur et Relecteur, flow « Mise à jour du site ».
- `seed.mjs` : importe les textes et images actuels du site dans les champs et collections encore vides.
  Les 78 pages de rubrique sont créées en brouillon, sans corps, et une ligne de visibilité est créée pour chaque ouvrage
  du registre qui n'en a pas encore. Sur une base déjà remplie, il ajoute l'anglais aux fiches dont le texte français est
  resté celui d'origine ; un texte français réécrit reste à traduire à la main.

Hors Docker : Node 22.18 minimum, `DIRECTUS_URL`, et `DIRECTUS_TOKEN` (ou e-mail / mot de passe administrateur).

## Rôles et circuit de validation

| Rôle | Droits |
|---|---|
| Rédacteur | crée et modifie en `draft` ou `in_review` ; ne publie pas, ne supprime pas |
| Relecteur | tous droits sur le contenu ; publie (`published`) |
| Administrateur | modèle, utilisateurs, réglages |

Un contenu n'apparaît sur le site que s'il est `published`. Exception sans workflow : `ouvrages_visibilite` n'a pas de
statut ; sa case `visible` décide directement, car le site doit pouvoir lire aussi les lignes masquées pour appliquer le
masquage. Une image n'apparaît que si « Visible sur le site » est coché. Pour chaque image, renseigner l'auteur, la
licence et la source : la page Crédits est générée à partir de ces champs.

## Règles de saisie

- Chaque texte a trois champs : `_fr`, `_ar` et `_en`. Un champ vide garde le texte par défaut du site (rien ne casse).
  Exception : dans les listes (cartes de l'accueil, rendez-vous), un champ anglais vide affiche le français.
- Une page de rubrique devient visible par les moteurs de recherche et entre dans le sitemap dès que son corps est
  publié dans la langue concernée. Sans corps, elle reste « en préparation » (noindex).
- Corps en Markdown simple : titres `##`, listes, **gras**, *italique*, liens, citations `>`. Le HTML n'est pas interprété.
- Ne jamais inventer citations, dates ni références : renseigner les sources et la nature du contenu.

## Transcription et traduction des vidéos

Collection **Transcriptions** (une fiche par vidéo). L'interface affiche le lecteur à gauche et les segments à droite :
horodatage début / fin, transcription dans la langue parlée, traduction française, traductions arabe et anglaise
(facultatives, à afficher par les cases à cocher), remarque.

1. Créer ou choisir la fiche **Vidéos** (identifiant YouTube, ou fichier vidéo / audio joint s'il n'est pas sur YouTube).
2. Créer une fiche **Transcriptions**, choisir la vidéo : le lecteur apparaît.
3. Lancer la lecture ; à chaque phrase, `Ctrl+Entrée` (ou « Nouveau segment ici ») clôt le segment précédent et en ouvre un.
   « Écouter » rejoue un segment seul ; vitesse 0,5 à 1,25.
4. Enregistrer souvent. Passer en relecture, puis publication par un relecteur.

Les notes internes et le fichier média ne sont jamais exposés au public. Le site n'affiche pas encore les transcriptions.

## Traduction et correction des textes

Collection **Traductions de textes** (une fiche par texte). L'interface aligne chaque paragraphe : original à gauche,
traductions française, arabe et anglaise à droite (cases à cocher pour choisir les langues affichées). Si un fichier
PDF ou une image est joint, il s'affiche à côté pour vérifier la saisie.

1. Créer une fiche, indiquer la langue de l'original ; joindre le fichier original, ou choisir un document de la bibliothèque.
2. « Importer un texte » : coller le texte original ; chaque ligne vide sépare deux paragraphes. « Fusionner avec le
   suivant » et « Insérer après » corrigent le découpage.
3. Traduire ou coller une traduction existante dans la colonne de la langue.
4. Correction : le traducteur qualifié corrige directement la traduction puis coche « Relu ». Toute modification ultérieure
   d'une traduction relue retire la coche. « Non relus seulement » n'affiche que ce qui reste à relire ; le compteur
   indique l'avancement par langue.
5. Enregistrer souvent ; passer en relecture, puis publication par un relecteur.

Une seule personne à la fois par fiche : Directus n'a pas d'édition simultanée, le dernier enregistrement l'emporte.
L'historique (onglet « Révisions ») permet de revenir à une version précédente. Les notes internes et le fichier
original ne sont jamais exposés au public. Le site n'affiche pas encore ces traductions.

## Délai d'affichage

Le site relit Directus toutes les 5 minutes. Le flow « Mise à jour du site » (déclenché à l'enregistrement) force la
mise à jour immédiate via `POST /api/revalidate` du site (jeton `REVALIDATE_TOKEN`). Si Directus est indisponible,
le site continue de servir la dernière version connue.
