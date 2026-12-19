#!/usr/bin/env bash
# Tunnel sécurisé vers l'Elasticsearch de production (aucun port exposé publiquement —
# la sécurité repose sur SSH ; xpack.security est désactivé dans le conteneur).
#
# Usage :
#   ./deploy/es-tunnel.sh [port-local]     # défaut 9200 — Ctrl+C pour fermer
#
# Ensuite : http://localhost:9200 dans curl / elasticvue / Kibana local.
# L'IP interne du conteneur est résolue à chaque lancement (elle change si le conteneur
# est recréé) — ne jamais la coder en dur.
set -euo pipefail

PORT="${1:-9200}"
HOST_ALIAS="${SSH_HOST:-jamah-vm}"
CONTAINER="jamah-elasticsearch-1"

ES_IP="$(ssh -o BatchMode=yes "$HOST_ALIAS" "docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' $CONTAINER" 2>/dev/null)"
if [ -z "$ES_IP" ]; then
  echo "Impossible de résoudre l'IP de $CONTAINER (conteneur arrêté ? accès SSH ?)" >&2
  exit 1
fi

echo "Elasticsearch de production : conteneur $CONTAINER @ $ES_IP"
echo "Tunnel : http://localhost:$PORT  (Ctrl+C pour fermer)"
echo "Essai rapide : curl http://localhost:$PORT/_cat/indices?v"
echo

# ExitOnForwardFailure : échoue proprement si le port local est déjà pris
exec ssh -o BatchMode=yes -o ExitOnForwardFailure=yes -N \
  -L "$PORT:$ES_IP:9200" "$HOST_ALIAS"
