#!/usr/bin/env bash
# Parcours de bout en bout contre un serveur démarré (build de production en CI).
# Usage : bash scripts/e2e-smoke.sh http://127.0.0.1:3333
# À enrichir à chaque lot : un parcours par fonctionnalité livrée (voir docs/CI-CD.md).
set -euo pipefail

BASE="${1:-http://127.0.0.1:3333}"
API="$BASE/api/v1"
EMAIL="e2e-$(date +%s)-$RANDOM@example.com"
PASSWORD='motdepasse-e2e-solide'
FAILURES=0
TMP_BODY=$(mktemp)
trap 'rm -f "$TMP_BODY"' EXIT

# json <corps> <expression JS sur d> : lit une valeur sans dépendre de jq
json() { node -e 'const d = JSON.parse(process.argv[1]); console.log(eval(process.argv[2]))' "$1" "$2"; }

# expect <statut attendu> <libellé> <arguments curl...> ; le corps est laissé dans $BODY
expect() {
  local expected="$1" label="$2"; shift 2
  local status
  status=$(curl -sS -o "$TMP_BODY" -w '%{http_code}' -H 'Accept: application/json' "$@")
  BODY=$(cat "$TMP_BODY")
  if [ "$status" = "$expected" ]; then
    echo "ok   $label ($status)"
  else
    echo "FAIL $label : attendu $expected, reçu $status — $BODY"
    FAILURES=$((FAILURES + 1))
  fi
}

expect 200 'GET / répond' "$BASE/"
expect 200 'santé : API et base joignables' "$API/health"

expect 422 'inscription invalide refusée' -X POST "$API/auth/signup" \
  -H 'Content-Type: application/json' -d '{"email":"pas-un-email","password":"x"}'

expect 200 'inscription' -X POST "$API/auth/signup" -H 'Content-Type: application/json' \
  -d "{\"fullName\":\"E2E Test\",\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\",\"passwordConfirmation\":\"$PASSWORD\"}"
if json "$BODY" 'd.data.user.password !== undefined' | grep -q true; then
  echo "FAIL le mot de passe fuit dans la réponse"; FAILURES=$((FAILURES + 1))
fi

expect 400 'connexion avec un mauvais mot de passe' -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' -d "{\"email\":\"$EMAIL\",\"password\":\"mauvais\"}"

expect 200 'connexion' -X POST "$API/auth/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"
TOKEN=$(json "$BODY" 'd.data.token')

expect 401 'profil sans authentification' "$API/account/profile"
expect 200 'profil authentifié' "$API/account/profile" -H "Authorization: Bearer $TOKEN"
expect 200 'déconnexion' -X POST "$API/account/logout" -H "Authorization: Bearer $TOKEN"
expect 401 'profil après déconnexion' "$API/account/profile" -H "Authorization: Bearer $TOKEN"

if curl -sS -o /dev/null -D - -X OPTIONS "$API/auth/login" -H 'Origin: https://attaquant.example' \
  -H 'Access-Control-Request-Method: POST' | grep -qi '^access-control-allow-origin'; then
  echo "FAIL CORS : une origine tierce est autorisée"; FAILURES=$((FAILURES + 1))
else
  echo "ok   aucune origine tierce autorisée (CORS)"
fi

expect 404 'route inconnue' "$API/inexistante"
if ! json "$BODY" 'd.errors[0].message' | grep -q 'Ressource introuvable.'; then
  echo "FAIL le message de 404 n'est pas en français : $BODY"; FAILURES=$((FAILURES + 1))
fi
if echo "$BODY" | grep -qiE 'stack|sqlite|postgres|relation "|select |at .*\.js'; then
  echo "FAIL une erreur expose des détails internes"; FAILURES=$((FAILURES + 1))
fi

if [ "$FAILURES" -gt 0 ]; then
  echo "$FAILURES vérification(s) en échec"; exit 1
fi
echo 'Parcours de bout en bout : OK'
