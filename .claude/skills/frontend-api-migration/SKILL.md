---
name: frontend-api-migration
description: Débrancher le frontend TanStack Start de Doztra Forms de Supabase et de Lovable pour le faire parler à son API AdonisJS privée (même origine, session par cookie, client typé Tuyau). À lire avant de modifier src/lib/api, de remplacer un createServerFn ou un appel supabase.*, de toucher à la session côté navigateur, aux gardes de routes, à vite.config.ts, ou de supprimer src/integrations.
---

# Frontend → API AdonisJS

Le frontend est **conservé** : mêmes écrans, mêmes textes, mêmes composants. Seule la couche de
données change. Ne pas profiter de la migration pour retoucher l'interface.

L'API n'existe que pour ce frontend : elle est appelée sur la **même origine** (`/api/v1/...`),
l'utilisateur est reconnu par un **cookie de session** posé par l'API, et les types des appels
viennent **du backend** (Tuyau). Conséquences : aucun jeton dans le navigateur, aucun réglage
CORS, aucun type d'API recopié à la main.

## Ce qui disparaît

| Aujourd'hui | Remplacé par |
| --- | --- |
| `src/lib/forms.functions.ts`, `src/lib/backoffice.functions.ts` (`createServerFn`) | `src/lib/api/forms.ts`, `src/lib/api/backoffice.ts` |
| `src/integrations/supabase/*` (client, middleware, types générés) | `src/lib/api/client.ts` (client Tuyau), `src/lib/api/use-auth.ts` ; types fournis par le registre du backend |
| `src/integrations/lovable/*`, `@lovable.dev/cloud-auth-js` (Google) | lien vers `/api/v1/auth/google/redirect` (le retour arrive déjà connecté sur `/dashboard`) |
| `attachSupabaseAuth` dans `src/start.ts` | supprimé : le cookie de session part tout seul avec chaque appel de même origine |
| `supabase.storage` dans `BrandingCard.tsx` | `POST /forms/:id/branding/:kind` (multipart) |
| `src/lib/app-env.ts` (dev/prod par nom d'hôte) | supprimé ; l'environnement est celui de l'API appelée |
| `src/lib/db-error.ts` | supprimé (géré par l'API) |
| `@lovable.dev/vite-tanstack-config`, `src/lib/lovable-error-reporting.ts` | configuration Vite/TanStack Start standard |
| `src/assets/doztra-logo.png.asset.json` (pointeur vers `/__l5e/…`) | fichier image local importé |
| `supabase/`, `drizzle/`, `drizzle.config.ts`, `.lovable/` | supprimés |

Fichiers qui appellent Supabase directement (à passer en revue un par un) :
`src/routes/auth.tsx`, `index.tsx`, `examples.index.tsx`, `examples.$slug.tsx`, `backoffice.tsx`,
`__root.tsx`, `_authenticated/route.tsx`, `src/components/layout/AppShell.tsx`,
`src/components/builder/BrandingCard.tsx`, `src/start.ts`.

## Relais `/api` (même origine)

```ts
// vite.config.ts (développement)
server: { proxy: { '/api': { target: 'http://localhost:3333', changeOrigin: false } } }
```

En production, le reverse proxy du site relaie `/api/` vers AdonisJS (backlog E8-01). Le
navigateur ne connaît jamais l'adresse réelle de l'API ; il n'y a pas de variable `VITE_API_URL`.

## Client typé (Tuyau)

Doc : `guides/frontend/api-client.md` et `guides/frontend/tanstack-query.md` sous
https://docs.adonisjs.com/. Mise en place = ticket E0-07 :

- backend : `@tuyau/core` + hook `generateRegistry()` dans `adonisrc.ts` → registre généré dans
  `.adonisjs/client/` du dépôt `doztra-forms-api`, exposé par ses exports `./registry` et `./data` ;
- frontend : **même version** de `@tuyau/core`, dépendance
  `"doztra-forms-api": "link:../doztra-forms-api"` dans `package.json` (dépôts voisins, PRD D1),
  `experimentalDecorators: true` si le compilateur le demande ;
- le frontend n'importe du backend **que des types et le registre**, jamais un modèle, un
  service ou une configuration (ils finiraient dans le bundle du navigateur).

```ts
// src/lib/api/client.ts
import { createTuyau } from '@tuyau/core/client'
import { registry } from 'doztra-forms-api/registry'

export const client = createTuyau({
  // navigateur : même origine ; rendu serveur : adresse interne de l'API
  baseUrl: typeof window === 'undefined' ? (process.env.API_URL ?? 'http://localhost:3333') : '/',
  registry,
  headers: { Accept: 'application/json' },
})

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string,
              public fields?: { field: string; message: string }[]) { super(message) }
}

/** Convertit une erreur Tuyau en ApiError avec un message français affichable. */
export function toApiError(error: unknown): ApiError {
  // TuyauNetworkError → status 0, « Connexion au serveur impossible. Vérifiez votre connexion et réessayez. »
  // TuyauHTTPError    → status, premier `errors[0].message` / `code` renvoyé par l'API
  // sinon             → « Une erreur est survenue. Veuillez réessayer. »
}
```

```ts
// src/lib/api/forms.ts — une fonction par endpoint, mêmes noms qu'avant
export const listMyForms = () => client.api.forms.index().catch((e) => { throw toApiError(e) })
export const saveForm = (input: SaveFormInput) =>
  client.api.forms.update({ params: { id: input.id }, body: input }).catch((e) => { throw toApiError(e) })
```

- Le nom de la route (`.as('forms.index')` côté backend) donne l'appel (`client.api.forms.index`).
  Table de correspondance : `docs/PRD.md` §7.
- Garder le **même nom et la même forme de retour** que l'ancienne fonction serveur, pour que les
  écrans changent le moins possible. Les clés TanStack Query existantes sont conservées ; seul
  `queryFn` / `mutationFn` change. `@tuyau/react-query` (`queryOptions()`, `mutationOptions()`)
  est permis pour du code nouveau, pas imposé aux écrans existants.
- Les types d'entrée et de sortie se lisent sur le client (section « Retrieving typings » de la
  doc) : ne pas créer de `types.ts` qui les recopie.
- Envoi de fichier : passer un `File` dans `body`, Tuyau bascule seul en `FormData`.
- L'API renvoie du camelCase (`createdAt`) là où Supabase renvoyait du snake_case
  (`created_at`, `response_count`) : convertir dans `src/lib/api/*.ts`, pas dans les composants.
- Aucun `fetch` direct vers l'API dans un composant ou une route : tout passe par `client`.

## Session

Il n'y a **rien à stocker** côté navigateur : pas de jeton, pas de `localStorage`. Le cookie de
session est `httpOnly` (illisible en JavaScript) et accompagne chaque appel de même origine.

```ts
// src/lib/api/use-auth.ts — remplace supabase.auth.*
export const profileQuery = { queryKey: ['account', 'profile'], queryFn: getProfile, retry: false, staleTime: 60_000 }
export function useAuth() { /* useQuery(profileQuery) → { user, isAuthenticated, isLoading } */ }
```

- « Suis-je connecté ? » = `GET /account/profile` répond 200 (connecté) ou 401 (non connecté).
  Un 401 sur cette requête n'est pas une erreur à afficher.
- Garde `_authenticated/route.tsx` : dans le navigateur, `ensureQueryData(profileQuery)` ; 401 →
  redirection `/auth`. Au rendu serveur il n'y a pas de session, comme aujourd'hui.
- Garde `backoffice.tsx` : `GET /backoffice/context`, 403 → `/dashboard`.
- Connexion réussie : `queryClient.setQueryData(['account','profile'], user)` puis `/dashboard`.
- Déconnexion (`AppShell.tsx`) : `POST /account/logout`, `queryClient.clear()`, redirection `/`.
  Le nettoyage manuel du stockage et des cookies `sb-*` disparaît (l'API expire son cookie).
- Un 401 reçu sur n'importe quel autre appel (session expirée) : vider le cache du profil et
  renvoyer vers `/auth`.
- Comportements à préserver : connecté → `/` redirige vers `/dashboard` ; boutons « Se
  connecter » / « Commencer » masqués quand une session existe ; la requête
  `backoffice-context` ne part que s'il y a une session.

## Pages de connexion

- Inscription : `POST /auth/signup` puis message « Compte créé. Vérifiez votre boîte mail pour
  confirmer votre adresse, puis connectez-vous. » et on reste sur la page.
- Nouvelle route : `/auth/verify` (lit `?token`, appelle `POST /auth/verify-email`).
- Google : `window.location.href = '/api/v1/auth/google/redirect'`. L'API ouvre la session et
  renvoie sur `/dashboard` ; en cas de refus elle renvoie sur `/auth?error=…`, à afficher avec
  le message existant. Pas de page `/auth/callback`.
- `authErrorMessage()` se base désormais sur `ApiError.code` ; garder les libellés.

## Rendu serveur

- Pages publiques (`/`, `/examples`, `/examples/:slug`, `/trust`) : aucun appel d'API.
- `/f/:formId` : le `loader` appelle `GET /public/forms/:id` pour le titre et la description de
  partage. Au rendu serveur, le client appelle l'adresse interne `API_URL` (pas de cookie :
  route publique) ; dans le navigateur, la même origine. Formulaire introuvable → `notFound()`.
- Les routes protégées ne chargent leurs données que dans le navigateur : le serveur de rendu ne
  transmet pas le cookie du visiteur à l'API.
- Plus aucun `createServerFn` pour les données. Supprimer `functionMiddleware` de `src/start.ts`.

## Sortie de l'outillage Lovable

1. `vite.config.ts` : remplacer `@lovable.dev/vite-tanstack-config` par les plugins explicites
   (`tanstackStart`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `vite-tsconfig-paths`), cible
   de build Node. Suivre la doc TanStack Start de la version installée
   (`@tanstack/react-start` 1.168.x) ; ne pas changer de version pendant la migration.
2. Retirer du `package.json` : `@lovable.dev/*`, `@supabase/supabase-js`, `drizzle-kit`,
   `drizzle-orm`, `postgres`. Scripts `prebuild*` / `clean:install` à revoir.
3. `.env` : `API_URL` (adresse interne de l'API, lue côté serveur uniquement) ; pas de
   `VITE_API_URL` ; supprimer toutes les `SUPABASE_*`.
4. Métadonnées : canoniques et `og:url` restent sur `https://forms.doztra.cloud` ; retirer toute
   URL `*.lovable.app`.
5. `AGENTS.md` : retirer le bloc `LOVABLE`.

Contrôle final :

```sh
rg -i "supabase|lovable|__l5e" --glob '!docs/**' --glob '!.claude/**' --glob '!CLAUDE.md'   # doit être vide
pnpm build && pnpm test
```

## Ordre de migration des écrans

1. Relais `/api` + client typé + session + pages de connexion (rien d'autre ne fonctionne sans).
2. Liste des formulaires, création, tableau de bord.
3. Éditeur (lecture, enregistrement, statut, suppression), puis logo/couverture.
4. Page de test, réponses.
5. Formulaire public `/f/:formId`.
6. Backoffice.
7. Nettoyage et contrôle `rg`.

Après chaque étape : vérifier l'écran dans un navigateur, connecté **et** déconnecté.
