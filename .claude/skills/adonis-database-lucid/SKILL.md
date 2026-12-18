---
name: adonis-database-lucid
description: PostgreSQL et Lucid ORM pour le backend AdonisJS de Doztra Forms. À lire avant d'écrire une migration, un modèle, une factory, une requête d'agrégat ou de statistiques, une transaction, ou de configurer la connexion à la base.
---

# Base de données — PostgreSQL + Lucid

Doc : `https://docs.adonisjs.com/guides/database/lucid.md`, détails sur https://lucid.adonisjs.com
(migrations, schema classes, relations, transactions).

## Connexion

```sh
npm i pg && npm rm better-sqlite3
```

`config/database.ts` : `connection: 'postgres'`, client `pg`, `DB_HOST`, `DB_PORT`, `DB_USER`,
`DB_PASSWORD`, `DB_DATABASE` (déclarés dans `start/env.ts`), `migrations.naturalSort: true`,
`schemaGeneration.enabled: true`. `.env.test` pointe sur une base distincte (`doztra_test`).

**Une base par environnement.** Ne jamais recréer le système `public`/`prod` par schéma de
l'ancien backend, ni choisir la base d'après l'en-tête `host`.

## Migrations

`node ace make:migration create_forms_table`, puis `node ace migration:run` (régénère
`database/schema.ts`). Modèle de référence : `docs/PRD.md` §6.

```ts
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'forms'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('owner_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.text('title').notNullable().defaultTo('Nouveau formulaire')
      table.text('description').notNullable().defaultTo('')
      table.enu('status', ['draft', 'published'], { useNative: true, enumName: 'form_status' })
        .notNullable().defaultTo('draft')
      table.jsonb('schema').notNullable().defaultTo('{"fields":[]}')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.index(['owner_id', 'updated_at'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS form_status')
  }
}
```

Règles :
- Clés primaires **UUID** partout, attribuées par l'API (aucune reprise de données). La table
  `auth_access_tokens` du kit est supprimée (pas de jetons) ; la table `sessions` vient de
  `node ace make:session-table` et sa colonne `user_id` doit pouvoir contenir un UUID.
- Première migration : `CREATE EXTENSION IF NOT EXISTS citext` et `pgcrypto`.
- `users.email` en `citext` unique.
- Toute clé étrangère vers `users` ou `forms` : `onDelete('CASCADE')` (supprimer un formulaire
  supprime réponses et secret).
- Une migration déjà fusionnée ne se modifie pas : en créer une nouvelle.

## Modèles

Les colonnes viennent de la classe générée ; le modèle n'ajoute que relations, hooks et logique.

```ts
import { FormSchema } from '#database/schema'
import { belongsTo, hasMany, hasOne, beforeCreate } from '@adonisjs/lucid/orm'
import { randomUUID } from 'node:crypto'

export default class Form extends FormSchema {
  static selfAssignPrimaryKey = true

  @beforeCreate()
  static assignId(form: Form) {
    form.id ??= randomUUID()   // l'import fournit l'id d'origine
  }

  @belongsTo(() => User, { foreignKey: 'ownerId' }) declare owner: BelongsTo<typeof User>
  @hasMany(() => Response) declare responses: HasMany<typeof Response>
  @hasOne(() => FormSecret) declare secret: HasOne<typeof FormSecret>
}
```

Colonnes JSONB (`forms.schema`, `responses.data`, `audit_logs.metadata`) : typer via
`database/schema_rules.ts` (voir « schema classes » dans la doc Lucid) plutôt que `any`.
`forms.schema` se lit toujours à travers `FormSchemaService.safeParse()` (lecture tolérante :
un JSON ancien ou abîmé ne doit jamais faire planter une page).

## Requêtes : ce qui remplace la RLS

Il n'y a plus de filet de sécurité dans la base. Chaque requête d'une route créateur porte son
filtre :

```ts
Form.query().where('owner_id', user.id)                       // mes formulaires
Response.query().where('form_id', form.id)                    // après avoir chargé MON formulaire
```

Interdit sur une route authentifiée : `Form.find(params.id)`, `Response.query().where('id', …)`
sans passer par le formulaire du propriétaire.

## Agrégats (ne plus compter en mémoire)

L'ancien code chargeait toutes les lignes pour compter. Ici :

```ts
// Liste avec nombre de réponses
const forms = await Form.query()
  .where('owner_id', user.id)
  .withCount('responses')
  .orderBy('updated_at', 'desc')
  .paginate(page, perPage)          // $extras.responses_count

// Tableau de bord
const [row] = await db
  .from('responses')
  .join('forms', 'forms.id', 'responses.form_id')
  .where('forms.owner_id', user.id)
  .select(
    db.raw('count(*)::int as total'),
    db.raw("count(*) filter (where submitted_at >= now() - interval '7 days')::int as last7"),
    db.raw("count(*) filter (where submitted_at >= now() - interval '14 days' and submitted_at < now() - interval '7 days')::int as prev7"),
    db.raw('max(submitted_at) as last_at')
  )
```

Les champs attendus par l'interface sont ceux de `getDashboardStats` et `getPlatformStats` de
l'ancien code (voir PRD F-R2, F-B6) : garder les mêmes noms dans le transformer.

## Transactions

```ts
await db.transaction(async (trx) => {
  form.useTransaction(trx)
  await form.merge({ title, description, schema: stripped }).save()
  await FormSecret.updateOrCreate({ formId: form.id }, { accessPassword }, { client: trx })
})
```

Obligatoire pour : enregistrement d'un formulaire (formulaire + secret) et envoi d'une réponse.
Pour le plafond de réponses, verrouiller la ligne du formulaire (`.forUpdate()`) dans la
transaction avant de compter puis d'insérer, sinon deux envois simultanés dépassent le plafond.

## Données d'essai

Factories dans `database/factories`, seeder de dev dans `database/seeders`. Dans les tests :
`group.each.setup(() => testUtils.db().truncate())`.
