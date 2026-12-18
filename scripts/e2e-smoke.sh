#!/usr/bin/env bash
# Parcours de bout en bout contre un serveur démarré (build de production en CI).
# Usage : MAILPIT_URL=http://127.0.0.1:8025 bash scripts/e2e-smoke.sh http://127.0.0.1:3333
# MAILPIT_URL est obligatoire : la connexion exige l'adresse confirmée par le lien de l'email.
# Limites de débit : 2 inscriptions par passage ; au-delà de 2 passages par heure contre le même
# serveur, vider la table rate_limits.
# À enrichir à chaque lot : un parcours par fonctionnalité livrée (voir docs/CI-CD.md).
set -euo pipefail

BASE="${1:-http://127.0.0.1:3333}"
: "${MAILPIT_URL:?MAILPIT_URL requis (lien de confirmation lu dans Mailpit)}"
API="$BASE/api/v1"
EMAIL="e2e-$(date +%s)-$RANDOM@example.com"
PASSWORD='motdepasse-e2e-solide'
FAILURES=0
TMP_BODY=$(mktemp)
JAR=$(mktemp)
OLD_JAR=$(mktemp)
LOGO=$(mktemp)
trap 'rm -f "$TMP_BODY" "$JAR" "$OLD_JAR" "$OLD_JAR.txt" "$LOGO"' EXIT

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

expect 201 'inscription (sans ouverture de session)' -X POST "$API/auth/signup" \
  -H 'Content-Type: application/json' -c "$JAR" -b "$JAR" \
  -d "{\"fullName\":\"E2E Test\",\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\",\"passwordConfirmation\":\"$PASSWORD\"}"
if json "$BODY" 'd.data.password !== undefined || d.data.token !== undefined' | grep -q true; then
  echo "FAIL mot de passe ou jeton dans la réponse"; FAILURES=$((FAILURES + 1))
fi
expect 401 'pas de session après inscription' "$API/account/profile" -c "$JAR" -b "$JAR"
expect 403 'connexion refusée tant que l’adresse n’est pas confirmée' -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' -c "$JAR" -b "$JAR" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"

# Email de confirmation : reçu, et lien vers FRONTEND_URL/auth/verify.
{
  MAIL_TEXT=""
  for i in $(seq 1 20); do
    MAIL_ID=$(curl -fsS "$MAILPIT_URL/api/v1/search?query=to:$EMAIL" \
      | node -e "let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{const m=JSON.parse(s).messages;process.stdout.write(m.length?m[0].ID:'')})")
    if [ -n "$MAIL_ID" ]; then
      MAIL_TEXT=$(curl -fsS "$MAILPIT_URL/api/v1/message/$MAIL_ID" | node -e "let s='';process.stdin.on('data',c=>s+=c).on('end',()=>process.stdout.write(JSON.parse(s).Text))")
      break
    fi
    sleep 0.5
  done
  if echo "$MAIL_TEXT" | grep -q "${FRONTEND_URL:-https://}.*/auth/verify?token="; then
    echo "ok   email de confirmation reçu avec son lien"
  else
    echo "FAIL email de confirmation absent ou sans lien"; FAILURES=$((FAILURES + 1))
  fi
  TOKEN=$(echo "$MAIL_TEXT" | sed -n 's/.*token=\([A-Za-z0-9_-]*\).*/\1/p' | head -1)
  expect 204 'confirmation de l’adresse' -X POST "$API/auth/verify-email" \
    -H 'Content-Type: application/json' -d "{\"token\":\"$TOKEN\"}"
  expect 400 'lien de confirmation déjà utilisé' -X POST "$API/auth/verify-email" \
    -H 'Content-Type: application/json' -d "{\"token\":\"$TOKEN\"}"
}
# Renvoi de confirmation : réponse identique pour un email inconnu, puis limite de 3 par heure
# et par email (compteurs en base, PRD S4).
UNKNOWN="inconnu-$EMAIL"
for i in 1 2 3; do
  expect 202 "renvoi de confirmation $i/3 (réponse identique pour un email inconnu)" -X POST \
    "$API/auth/resend-verification" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$UNKNOWN\"}"
done
expect 429 'renvoi de confirmation limité' -X POST "$API/auth/resend-verification" \
  -H 'Content-Type: application/json' -d "{\"email\":\"$UNKNOWN\"}"

expect 400 'connexion avec un mauvais mot de passe' -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' -d "{\"email\":\"$EMAIL\",\"password\":\"mauvais\"}"

expect 403 "écriture depuis une autre origine refusée" -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' -H 'Origin: https://attaquant.example' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"

expect 415 'formulaire urlencoded refusé' -X POST "$API/auth/login" \
  -H 'Content-Type: application/x-www-form-urlencoded' -d "email=$EMAIL&password=$PASSWORD"

expect 200 'connexion (cookie de session)' -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' -c "$JAR" -b "$JAR" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"
if ! json "$BODY" 'Array.isArray(d.data.roles)' | grep -q true; then
  echo "FAIL rôles absents de la réponse de connexion"; FAILURES=$((FAILURES + 1))
fi
cp "$JAR" "$OLD_JAR"

expect 401 'profil sans cookie' "$API/account/profile"
expect 200 'profil avec le cookie de session' "$API/account/profile" -c "$JAR" -b "$JAR"
expect 401 'backoffice sans session' "$API/backoffice/context"
expect 403 'backoffice refusé à un créateur' "$API/backoffice/context" -c "$JAR" -b "$JAR"
expect 403 'comptes du backoffice refusés à un créateur' "$API/backoffice/users" -c "$JAR" -b "$JAR"
expect 403 'formulaires du backoffice refusés à un créateur' "$API/backoffice/forms" -c "$JAR" -b "$JAR"
for path in responses audit-logs stats; do
  expect 403 "backoffice/$path refusé à un créateur" "$API/backoffice/$path" -c "$JAR" -b "$JAR"
done
expect 403 'suppression d’un compte refusée à un créateur' -X DELETE \
  "$API/backoffice/users/00000000-0000-4000-8000-000000000000" -c "$JAR" -b "$JAR"

# Formulaires du créateur (E3-03)
expect 401 'liste des formulaires sans session' "$API/forms"
expect 200 'liste des formulaires (vide)' "$API/forms" -c "$JAR" -b "$JAR"
expect 201 'création d’un formulaire vide' -X POST "$API/forms" -c "$JAR" -b "$JAR"
FORM_ID=$(json "$BODY" 'd.data.id')
expect 201 'création depuis un modèle' -X POST "$API/forms/from-template" -c "$JAR" -b "$JAR" \
  -H 'Content-Type: application/json' -d '{"slug":"contact-pro"}'
expect 200 'ouverture du formulaire dans l’éditeur' "$API/forms/$FORM_ID" -c "$JAR" -b "$JAR"
expect 200 'enregistrement depuis l’éditeur (mot de passe à part)' -X PUT "$API/forms/$FORM_ID" \
  -c "$JAR" -b "$JAR" -H 'Content-Type: application/json' \
  -d '{"title":"E2E","description":"","schema":{"fields":[{"id":"f1","type":"email"}],"settings":{"access":{"password":"e2e-secret"},"submission":{},"notifications":{}}}}'
if ! json "$BODY" 'd.data.title === "E2E" && d.data.schema.settings.access.password === "e2e-secret"' \
  | grep -q true; then
  echo "FAIL enregistrement : $BODY"; FAILURES=$((FAILURES + 1))
fi
expect 200 'description assainie à l’écriture' -X PUT "$API/forms/$FORM_ID" -c "$JAR" -b "$JAR" \
  -H 'Content-Type: application/json' \
  -d '{"title":"E2E","description":"<p onclick=\"x()\">ok</p><script>alert(1)</script>","schema":{"fields":[]}}'
if ! json "$BODY" 'd.data.description === "<p>ok</p>"' | grep -q true; then
  echo "FAIL assainissement : $BODY"; FAILURES=$((FAILURES + 1))
fi
expect 422 'enregistrement invalide refusé' -X PUT "$API/forms/$FORM_ID" -c "$JAR" -b "$JAR" \
  -H 'Content-Type: application/json' -d '{"title":"","description":"","schema":{"fields":[]}}'
expect 404 'formulaire inconnu' "$API/forms/00000000-0000-4000-8000-000000000000" \
  -c "$JAR" -b "$JAR"
# Image PNG de 1 × 1 pixel.
printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' \
  | base64 -d > "$LOGO"
printf 'pas une image' > "$OLD_JAR.txt"
# Chemins lisibles par curl (Windows : curl natif sous Git Bash).
native() { if command -v cygpath > /dev/null; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
expect 200 'envoi du logo' -X POST "$API/forms/$FORM_ID/branding/logo" -c "$JAR" -b "$JAR" \
  -F "file=@$(native "$LOGO");type=image/png;filename=logo.png"
LOGO_URL=$(json "$BODY" 'd.data.url')
expect 200 'logo servi' "$BASE$LOGO_URL"
expect 422 'faux logo refusé' -X POST "$API/forms/$FORM_ID/branding/logo" -c "$JAR" -b "$JAR" \
  -F "file=@$(native "$OLD_JAR.txt");type=image/png;filename=logo.png"
expect 204 'retrait du logo' -X DELETE "$API/forms/$FORM_ID/branding/logo" -c "$JAR" -b "$JAR"
expect 404 'logo retiré introuvable' "$BASE$LOGO_URL"
expect 200 'réponses du formulaire (vide)' "$API/forms/$FORM_ID/responses?perPage=10" -c "$JAR" -b "$JAR"
[ "$(json "$BODY" 'd.data.length === 0 && d.metadata.perPage === 10')" = true ] \
  || { echo "FAIL réponses : $BODY"; exit 1; }
expect 422 'pagination invalide refusée' "$API/forms/$FORM_ID/responses?perPage=500" -c "$JAR" -b "$JAR"
expect 200 'statistiques du tableau de bord' "$API/dashboard/stats" -c "$JAR" -b "$JAR"
[ "$(json "$BODY" 'd.data.formsCount === 2 && d.data.totalResponses === 0')" = true ] \
  || { echo "FAIL statistiques : $BODY"; exit 1; }
expect 200 'publication' -X PATCH "$API/forms/$FORM_ID/status" -c "$JAR" -b "$JAR" \
  -H 'Content-Type: application/json' -d '{"status":"published"}'
expect 200 'formulaire public (sans session)' "$API/public/forms/$FORM_ID"
if ! json "$BODY" 'Object.keys(d.data).sort().join() === "closeAt,description,id,passwordRequired,schema,submissionToken,title" && Object.keys(d.data.schema).sort().join() === "branding,fields"' | grep -q true; then
  echo "FAIL formulaire public : $BODY"; FAILURES=$((FAILURES + 1))
fi
SUBMISSION_TOKEN=$(json "$BODY" 'd.data.submissionToken')
# Anti-robots (E4-05) : envoi accepté seulement après le délai minimal, champ leurre vide.
sleep 3
expect 201 'réponse d’un visiteur (sans session)' -X POST "$API/public/forms/$FORM_ID/responses" \
  -H 'Content-Type: application/json' \
  -d '{"data":{},"website":"","submissionToken":"'"$SUBMISSION_TOKEN"'"}'
expect 201 'robot : fausse réussite (comptée plus bas : non enregistrée)' -X POST \
  "$API/public/forms/$FORM_ID/responses" -H 'Content-Type: application/json' \
  -d '{"data":{},"website":"https://spam.example","submissionToken":"'"$SUBMISSION_TOKEN"'"}'
expect 422 'réponse mal formée refusée' -X POST "$API/public/forms/$FORM_ID/responses" \
  -H 'Content-Type: application/json' -d '{"data":"x"}'
expect 200 'dépublication' -X PATCH "$API/forms/$FORM_ID/status" -c "$JAR" -b "$JAR" \
  -H 'Content-Type: application/json' -d '{"status":"draft"}'
expect 404 'formulaire dépublié invisible du public' "$API/public/forms/$FORM_ID"
expect 404 'réponse refusée sur un formulaire dépublié' -X POST "$API/public/forms/$FORM_ID/responses" \
  -H 'Content-Type: application/json' -d '{"data":{}}'
expect 201 'création d’un formulaire à supprimer' -X POST "$API/forms" -c "$JAR" -b "$JAR"
DOOMED_ID=$(json "$BODY" 'd.data.id')
expect 204 'suppression' -X DELETE "$API/forms/$DOOMED_ID" -c "$JAR" -b "$JAR"
expect 404 'formulaire supprimé introuvable' "$API/forms/$DOOMED_ID" -c "$JAR" -b "$JAR"
expect 200 'liste des formulaires (2)' "$API/forms" -c "$JAR" -b "$JAR"
if ! json "$BODY" 'd.data.length === 2 && d.data.find((f) => f.id === "'"$FORM_ID"'").responseCount === 1' \
  | grep -q true; then
  echo "FAIL liste des formulaires : $BODY"; FAILURES=$((FAILURES + 1))
fi
expect 204 'déconnexion' -X POST "$API/account/logout" -c "$JAR" -b "$JAR"
expect 401 'ancien cookie refusé après déconnexion' "$API/account/profile" -b "$OLD_JAR"

# Google : redirection avec état vers Google (le retour, lui, exige un vrai compte Google).
GOOGLE_HEADERS=$(curl -sS -o /dev/null -D - "$API/auth/google/redirect")
if echo "$GOOGLE_HEADERS" | grep -qi '^location: https://accounts.google.com/.*state=' \
  && echo "$GOOGLE_HEADERS" | grep -qi '^set-cookie: google_oauth_state='; then
  echo "ok   redirection Google avec état"
else
  echo "FAIL redirection Google sans état"; FAILURES=$((FAILURES + 1))
fi
expect 302 'retour Google sans état refusé' "$API/auth/google/callback?code=x&state=y"

if curl -sS -o /dev/null -D - -X OPTIONS "$API/auth/login" -H 'Origin: https://attaquant.example' \
  -H 'Access-Control-Request-Method: POST' | grep -qi '^access-control-allow-origin'; then
  echo "FAIL CORS : une origine tierce est autorisée"; FAILURES=$((FAILURES + 1))
else
  echo "ok   aucune origine tierce autorisée (CORS)"
fi

HEADERS=$(curl -sS -o /dev/null -D - "$API/health" | tr -d '\r' | tr 'A-Z' 'a-z')
for header in "content-security-policy: default-src 'none'" 'x-frame-options: deny' \
  'x-content-type-options: nosniff' 'strict-transport-security: max-age=15552000' \
  'x-robots-tag: noindex, nofollow'; do
  if echo "$HEADERS" | grep -qF "$header"; then
    echo "ok   en-tête $header"
  else
    echo "FAIL en-tête manquant : $header"; FAILURES=$((FAILURES + 1))
  fi
done

BIG=$(mktemp)
node -e "process.stdout.write(JSON.stringify({ email: 'a@b.c', password: 'x'.repeat(1100000) }))" > "$BIG"
expect 413 'corps JSON de plus de 1 Mo refusé' -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' --data-binary "@$BIG"
rm -f "$BIG"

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
