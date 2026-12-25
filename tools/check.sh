#!/bin/sh
# Tous les tests : syntaxe, règles, ouvertures, puis l'appli dans un vrai navigateur.
set -e
cd "$(dirname "$0")/.."
for f in $(find js -name '*.js' ! -path 'js/lib/*'); do node --input-type=module --check < "$f" || { echo "Erreur de syntaxe : $f"; exit 1; }; done
node tests/rules.test.mjs
node tests/openings.test.mjs
python3 tests/e2e.py
