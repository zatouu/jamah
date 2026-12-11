# Export de production : jamah-es-bulk.jsonl.gz

Contient les 16 490 documents (Coran + hadiths) **avec leurs vecteurs e5-large** au format bulk Elasticsearch.
Régénéré depuis l'index local validé — la production ne recalcule jamais les embeddings.

## Mise en service production (profil search)

1. Sur la VM : `docker compose -f deploy/compose.prod.yml --env-file .env --profile search up -d elasticsearch search`
   (le build du service search prend plusieurs minutes ; surveiller la RAM — e5-large ≈ 1,2 Go une fois chargé)
2. Copier l'export : `scp services/search/data/jamah-es-bulk.jsonl.gz ubuntu@35.180.202.239:/tmp/`
3. Créer l'index avec le bon schéma : `curl -X POST -H "Authorization: Bearer $SEARCH_INDEX_TOKEN" https://<hote>/v1/admin/setup` (ou en local sur la VM, port interne)
4. Charger : `zcat /tmp/jamah-es-bulk.jsonl.gz | curl -X POST http://localhost:9200/_bulk -H 'Content-Type: application/x-ndjson' --data-binary @-`
5. Vérifier : `curl localhost:9200/jamah-content/_count` → 716, puis une recherche test.
6. Brancher le site : variable `SEARCH_API_URL` dans l'environnement GitHub `production` + redéploiement.

## Régénérer l'export

Indexer localement puis lancer l'export scroll (script dans l'historique de session ou refaire : scroll _search + format bulk ndjson + gzip).
