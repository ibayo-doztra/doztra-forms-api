# Jeu d'essai des schémas de formulaire

Documents `forms.schema` partagés par les deux validateurs, qui doivent les classer de la même
façon :

- API : `app/validators/form_schema.ts` (VineJS), testé par `tests/unit/form_schema_fixtures.spec.ts` ;
- frontend : `formSchemaSchema` de `src/lib/field-types.ts` (Zod), testé contre ce dossier
  (`../doztra-forms-api/fixtures/form-schemas`).

Chaque fichier contient `{ "description": "…", "schema": … }`. `valid/` : accepté par les deux ;
`invalid/` : refusé par les deux. Toute évolution d'un type de champ ajoute ici au moins un cas
de chaque sorte, dans le même lot que les deux validateurs.

Écart connu, volontairement absent du jeu d'essai : `null` sur une clé facultative non nullable
(par exemple `"description": null`) est ignoré par VineJS et refusé par Zod.
