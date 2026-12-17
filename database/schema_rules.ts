import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

/**
 * Le générateur ne connaît pas les types PostgreSQL ajoutés par extension (citext apparaît
 * comme USER-DEFINED) : on les déclare colonne par colonne.
 */
const citext = { tsType: 'string', decorators: [{ name: '@column' }] }

export default {
  tables: {
    users: { columns: { email: citext } },
  },
} satisfies SchemaRules
