# CI/CD — doztra-forms-api

Dépôt : https://github.com/ibayo-doztra/doztra-forms-api

## Branches

```text
feature/E3-04-update-form ──PR──► develop ──PR de release──► main ──► déploiement manuel (deploy.sh)
hotfix/…  ──────────────────────────────────PR──────────────► main   (puis report sur develop)
```

| Branche | Rôle | Protection |
| --- | --- | --- |
| `main` | Production : ce qui est déployé. | PR obligatoire, push direct et force-push interdits, suppression interdite, checks obligatoires, conversations résolues, règles appliquées aussi aux admins. Une PR n'est acceptée que depuis `develop` ou `hotfix/*` (check `branch-policy`). |
| `develop` | Intégration, branche par défaut. Toutes les PR de travail la ciblent. | Mêmes règles ; la branche doit être à jour avant merge. |
| `feature/<ticket>-…`, `fix/…`, `chore/…` | Une branche et une PR par ticket du backlog, vers `develop`. | — |
| `hotfix/…` | Correctif urgent de production, PR vers `main`, puis PR `main → develop`. | — |

Release : ouvrir une PR `develop → main` intitulée `Release AAAA-MM-JJ`, la fusionner par **merge
commit** (pas de squash, pour garder `develop` et `main` alignés).

## Checks obligatoires

| Check | Workflow | Contenu |
| --- | --- | --- |
| `lint` | ci.yml | ESLint + Prettier (`--check`) |
| `typecheck` | ci.yml | `tsc --noEmit` ; le code généré `.adonisjs/` committé est à jour |
| `tests` | ci.yml | `npm test` : suites Japa `unit` et `functional` (HTTP réel), service PostgreSQL 18 |
| `e2e` | ci.yml | Build de production (`node ace build`), migrations, démarrage de `bin/server.js`, puis `scripts/e2e-smoke.sh` |
| `security` | ci.yml | `npm audit --omit=dev --audit-level=high`, `npm audit signatures`, gitleaks (secrets), absence de Supabase/Lovable dans le code |
| `dependency-review` | ci.yml (PR) | Refuse une dépendance ajoutée avec une vulnérabilité `high`+ |
| `codeql` | codeql.yml | Analyse statique `security-extended` (aussi chaque lundi) |
| `branch-policy` | ci.yml (PR) | Sur `main` uniquement : source `develop` ou `hotfix/*` |

Renommer un job casse la protection des branches : mettre à jour la liste ci-dessus et la
protection (Settings → Branches) dans le même commit.

## Règle « tout est testé »

Une PR qui ajoute ou modifie une fonctionnalité contient :

1. un test fonctionnel par route : nominal + 401 + 404 (ressource d'un autre) + 422 ;
2. le test de chaque règle de sécurité touchée, dans `tests/functional/security/` ;
3. le parcours correspondant dans `scripts/e2e-smoke.sh` lorsqu'il est visible du frontend.

La case à cocher du modèle de PR le rappelle. À ajouter dès que le registre npm est joignable :
mesure de couverture (`c8`) avec seuil bloquant dans le job `tests`.

## Déploiement

Pas de déploiement automatique : la topologie du serveur ne doit pas figurer dans ce dépôt
public. Le déploiement est lancé à la main sur le serveur par un script `deploy.sh` qui reste
**hors du dépôt** (ignoré par `.gitignore`). Ne committer ni ce script, ni adresse, chemin,
configuration Nginx ou compose de production. Le `Dockerfile` reste générique.

Avant de déployer : `main` à jour et CI verte sur le dernier commit de `main`.

## Dépendances

Dependabot ouvre chaque semaine des PR vers `develop` (npm, GitHub Actions, image Docker).
