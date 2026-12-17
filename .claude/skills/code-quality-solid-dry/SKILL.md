---
name: code-quality-solid-dry
description: Principes SOLID et DRY appliqués au code de Doztra Forms (backend AdonisJS et frontend React). À lire avant de créer un service, un contrôleur ou un module partagé, avant de dupliquer une règle métier, une requête ou un schéma, et lors d'une revue de code ou d'un refactoring.
---

# Qualité de code — SOLID et DRY

Ces principes servent la lisibilité et la sécurité : une règle écrite une seule fois ne peut
pas être oubliée à un endroit. Ils ne justifient pas d'abstraction spéculative : on extrait à la
**deuxième** répétition réelle, pas avant.

## SOLID, concrètement dans ce dépôt

**S — une seule responsabilité par fichier**

| Couche | Fait | Ne fait pas |
| --- | --- | --- |
| Contrôleur | lit la requête validée, appelle un service, renvoie un transformer | SQL, règle métier, envoi d'email |
| Validateur (VineJS) | forme et bornes des entrées | accès à la base hors règles `unique`/`exists` |
| Service | règle métier, transaction | lecture de `request`/`response` |
| Policy (Bouncer) | « cet utilisateur a-t-il le droit ? » | chargement de données |
| Transformer | forme de la sortie | requête, calcul métier |
| Modèle | colonnes, relations, portées de requête | logique d'un cas d'usage |

Un contrôleur de plus de ~15 lignes par action ou un service de plus de ~200 lignes est à
découper.

**O — étendre sans modifier.** Les types de champ sont un **registre** : un type = une entrée
(validation de la définition, validation d'une valeur, valeur vide). Ajouter un type ne touche
ni `response_submission_service.ts` ni un `switch` existant. Même principe pour les actions
d'audit et les sections du backoffice.

```ts
// app/services/field_types/registry.ts
export interface FieldTypeHandler {
  type: FieldType
  validateValue(field: Field, value: unknown): string | null   // message d'erreur ou null
}
export const fieldTypes = new Map<FieldType, FieldTypeHandler>([...])
```

**L — substitution.** Toute implémentation d'un contrat (disque Drive `fs`, faux de test,
transport mail) se comporte de la même façon pour l'appelant : mêmes erreurs, mêmes retours.
Les tests utilisent les faux fournis (`mail.fake()`, `drive.fake()`), sans branche `if (test)`.

**I — interfaces étroites.** Un service reçoit ce dont il a besoin (`{ formId, ownerId }`), pas
le `HttpContext` entier ni l'utilisateur complet. Côté React, un composant reçoit les champs
qu'il affiche, pas l'objet de requête.

**D — dépendre d'abstractions.** Les services reçoivent leurs dépendances par le conteneur
(`@inject()`), ce qui permet de les remplacer en test (`app.container.swap`). Le code métier
appelle `mail`, `drive`, `limiter`, `hash` : jamais `nodemailer`, `fs` ou un SDK directement.
L'hébergeur (Hostinger) n'apparaît que dans la configuration et `.env`.

## DRY — une seule source par règle

| Règle | Source unique |
| --- | --- |
| « Ce formulaire appartient à l'utilisateur » | portée `Form.query().withScopes((s) => s.ownedBy(user))` + `FormPolicy` |
| Contrôles d'envoi d'une réponse | `response_submission_service.ts` (page publique **et** page de test) |
| Types de l'API côté frontend | registre Tuyau généré ; aucune interface recopiée à la main |
| Schéma de formulaire | Zod (`src/lib/field-types.ts`) ↔ VineJS (`form_schema.ts`), tenus alignés par `fixtures/form-schemas/` |
| Balises HTML autorisées | une liste, miroir testé front/back (skill `security-hardening`) |
| Limites de débit | `start/limiter.ts` |
| Messages d'erreur français | `app/exceptions/messages.ts` (back), `src/lib/api/errors.ts` (front) |
| Pagination | `app/helpers/pagination.ts` (validateur + forme de sortie) |
| Audit | `audit_service.log()` ; jamais d'insertion directe dans `audit_logs` |
| Permissions du backoffice | une constante `BACKOFFICE_SECTIONS × LEVELS` dont dérivent colonnes, validateur et interface |
| Clés de cache TanStack Query | `src/lib/api/query-keys.ts` |
| Taille et types de fichiers | `config/uploads.ts`, exposé au frontend par le contrat |

Signaux de duplication à corriger : même `where('owner_id', …)` écrit dans trois contrôleurs,
même `try/catch` de message d'erreur dans plusieurs écrans, même liste d'options en dur à deux
endroits.

## Règles de style

- Fonctions courtes, retours anticipés, pas de drapeau booléen qui change le comportement
  d'une fonction (deux fonctions).
- Nommer d'après le métier (`publishForm`, `submitResponse`), pas la technique (`handleData`).
- Pas de `any` ; `unknown` + validation aux frontières.
- Aucune valeur magique : constantes nommées (`MAX_FIELDS = 500`).
- Pas de code mort ni de commentaire qui répète le code ; un commentaire explique un *pourquoi*.
- Côté React : logique de données dans des hooks (`useForms`, `useSubmitResponse`), composants
  d'affichage sans appel réseau.

## Liste de contrôle avant commit

- [ ] Chaque fichier touché a une seule raison de changer.
- [ ] Aucune règle métier ou d'accès écrite à deux endroits.
- [ ] Aucun SQL dans un contrôleur, aucun `HttpContext` dans un service.
- [ ] Les dépendances externes passent par un service AdonisJS remplaçable en test.
- [ ] `npm run lint && npm run typecheck && npm test` verts ; `pnpm test` vert.
