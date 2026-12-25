#!/bin/sh
# Mise en ligne de ChessFriends : tests → nouvelle version → envoi → vérification du site.
#   sh tools/deploy.sh "message"
# Si un seul test échoue, rien n'est mis en ligne.
set -e
cd "$(dirname "$0")/.."
[ -n "$1" ] || { echo 'Il manque le message : sh tools/deploy.sh "ce qui change"'; exit 1; }
sh tools/check.sh
V=$(( $(sed -n 's/.*APP_VERSION = \([0-9]*\).*/\1/p' js/state.js) + 1 ))
sed -i "s/APP_VERSION = [0-9]*/APP_VERSION = $V/" js/state.js
python3 tools/build_sw.py
git add -A && git commit -qm "v$V : $1"
CF_TESTED=1 git push -q origin HEAD:main
echo "v$V envoyée, attente de la mise en ligne…"
for i in $(seq 1 30); do
  sleep 10
  if curl -s "https://veqhzip.github.io/chessfriends/js/state.js?$(date +%s)" | grep -q "APP_VERSION = $V;"; then echo "✅ v$V est en ligne"; exit 0; fi
done
echo "⚠️ v$V envoyée mais pas encore visible sur le site"; exit 1
