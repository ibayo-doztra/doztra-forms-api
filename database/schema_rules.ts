import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

/**
 * Le générateur ne connaît pas les types PostgreSQL ajoutés par extension ni les enums natifs
 * (tous deux apparaissent comme USER-DEFINED) : on les déclare colonne par colonne.
 * Les colonnes JSONB sont typées avec les modèles (E1-02).
 */
const citext = { tsType: 'string', decorators: [{ name: '@column' }] }
const enumOf = (...values: string[]) => ({
  tsType: values.map((value) => `'${value}'`).join(' | '),
  decorators: [{ name: '@column' }],
})

export default {
  tables: {
    users: { columns: { email: citext } },
    forms: { columns: { status: enumOf('draft', 'published') } },
    user_roles: { columns: { role: enumOf('superadmin', 'backoffice') } },
  },
} satisfies SchemaRules
