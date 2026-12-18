---
name: legacy-data-migration
description: Reprise des données de l'ancien backend Supabase (Lovable Cloud) de Doztra Forms vers la base PostgreSQL de l'API AdonisJS. À lire avant d'écrire les scripts d'export, la commande node ace import:legacy, la reprise des comptes et mots de passe, le transfert des images du bucket form-branding, ou de préparer la bascule de production.
---

# Reprise des données et bascule

Objectif : toutes les données de production reprises, identifiants inchangés, liens `/f/:id` et
QR codes existants fonctionnels. Plan général : `docs/PRD.md` §10.

## Où sont les données aujourd'hui

Une seule base, deux schémas — **attention à ne pas importer les données de test** :

| Donnée | Source | Cible |
| --- | --- | --- |
| Formulaires de production | `prod.forms` | `forms` |
| Réponses de production | `prod.responses` | `responses` |
| Mots de passe d'accès | `prod.form_secrets` | `form_secrets` |
| Comptes | `auth.users` + `public.profiles` | `users` |
| Rôles | `public.user_roles` | `user_roles` |
| Permissions | `public.backoffice_permissions` | `backoffice_permissions` |
| Journal | `public.audit_logs` | `audit_logs` |
| Images | bucket `form-branding`, clés `{userId}/prod/{formId}/{kind}-{ts}.{ext}` (fichiers plus anciens : autres formes possibles) | Drive, clés `{userId}/{formId}/…` |

`public.forms`, `public.responses`, `public.form_secrets` sont les données de **développement** :
ne pas les importer en production (éventuellement dans la base de dev).

## Étude préalable (ticket E7-01) — à faire avant tout

Deux inconnues, **non vérifiées** à ce jour :

1. `auth.users` (dont l'empreinte du mot de passe) est-il exportable depuis Lovable Cloud ?
2. AdonisJS sait-il vérifier une empreinte bcrypt au format Supabase (`$2a$…`) ? Tester avec un
   compte de test : driver `bcrypt` de `config/hash.ts`, sinon un driver de hachage sur mesure
   qui vérifie l'ancien format et **re-hache en scrypt à la première connexion réussie**.

Selon le résultat :
- **A — reprise des mots de passe** : import de l'empreinte, re-hachage progressif.
- **B — réinitialisation** : `users.password = null`, email « définissez votre mot de passe »
  après la bascule ; exige le parcours mot de passe oublié (E9-01 devient P0).

Comptes Google : pas de mot de passe ; renseigner `google_id` si disponible, sinon le
rapprochement se fait par email vérifié au premier retour.

Écrire la conclusion dans `docs/PRD.md` §12 (R1).

## Export

Un fichier par table (JSON Lines), encodage UTF-8, colonnes JSONB intactes, dates en ISO avec
fuseau. Colonnes minimales de `auth.users` : `id`, `email`, empreinte, `email_confirmed_at`,
`created_at`, `last_sign_in_at`, fournisseur. Conserver le dossier d'export hors du dépôt (il
contient des données personnelles et des empreintes).

## Commande d'import

```sh
node ace make:command import_legacy
node ace import:legacy ./export --dry-run
node ace import:legacy ./export
```

Exigences :
- **Idempotente** : upsert par `id` ; relancer ne duplique rien (la bascule relance l'import).
- Ordre : `users` → `user_roles` / `backoffice_permissions` → `forms` → `form_secrets` →
  `responses` → `audit_logs`. Une transaction par table, lots de 1 000 lignes.
- **Identifiants et dates d'origine conservés** (`id`, `created_at`, `updated_at`,
  `submitted_at`) : désactiver les `autoCreate`/`autoUpdate` pendant l'import ou passer par le
  constructeur de requêtes.
- `users` : `email_verified_at = email_confirmed_at`, `full_name` depuis `profiles`.
- Exclure les comptes de test (`test.signup…@gmail.com`) et tout ce qui leur appartient.
- `forms.schema` : passer par `FormSchemaService.safeParse` ; retirer
  `settings.access.password` s'il traîne (il doit être dans `form_secrets`) ; retirer
  `branding.logoUrl` / `backgroundUrl` (URL signées Supabase) ; réécrire `logoPath` /
  `backgroundPath` vers la nouvelle clé.
- `form_secrets.access_password` : **retirer les espaces autour** à l'import. L'API reçoit la
  saisie du visiteur déjà nettoyée (bodyparser `trimWhitespaces`), donc un ancien mot de passe
  avec un espace au début ou à la fin ne correspondrait plus jamais. Un mot de passe vide après
  nettoyage : ne pas créer le secret (le formulaire devient ouvert), et le lister dans le
  rapport pour prévenir le créateur.
- Lignes orphelines (réponse sans formulaire, formulaire sans propriétaire) : ignorées et
  listées dans le rapport, jamais d'arrêt silencieux.
- Rapport final : lues / importées / ignorées par table. `--dry-run` produit le même rapport
  sans écrire.

## Images

1. Lister et télécharger tout le bucket `form-branding`.
2. Ne garder que les fichiers référencés par un `logoPath` / `backgroundPath` de production.
3. Déposer sur Drive sous `{userId}/{formId}/{nom}` ; mettre à jour le chemin dans le schéma.
4. Fichier référencé mais introuvable : mettre le chemin à `null` et le signaler dans le rapport.

## Contrôles après import

- Nombre de lignes par table = source (moins les exclusions listées).
- Somme de contrôle sur `responses.data` pour 100 réponses tirées au hasard.
- 20 formulaires publiés ouverts sur `/f/:id` ; un QR code existant scanné.
- Un formulaire protégé : le mot de passe d'origine est accepté.
- Connexion d'un compte email (option A) et d'un compte Google.
- Un super-admin retrouve ses droits et le journal d'audit.

## Bascule

1. J-7 : répétition générale complète sur une copie, durée mesurée.
2. Jour J : page de maintenance (écritures gelées) → dernier export → `import:legacy` →
   contrôles → changement DNS du site (l'API n'a pas de domaine propre) → vérification en production.
3. Retour arrière : tant que l'ancien backend est gelé et intact, repointer le DNS suffit. Passé
   la réouverture des écritures sur le nouveau, le retour arrière perd des données : fixer
   l'heure limite à l'avance.
4. J+14 : suppression de l'ancien backend et du dossier d'export.

Les sessions Supabase ne sont pas reprises : tous les utilisateurs se reconnectent une
fois après la bascule. Prévenir par email ou bandeau.
