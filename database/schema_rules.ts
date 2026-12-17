import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

/**
 * Le générateur ne connaît pas les types PostgreSQL ajoutés par extension ni les enums natifs
 * (tous deux apparaissent comme USER-DEFINED), et type les colonnes JSONB en `any` : on les
 * déclare colonne par colonne.
 */
const citext = { tsType: 'string', decorators: [{ name: '@column' }] }

const enumOf = (...values: string[]) => ({
  tsType: values.map((value) => `'${value}'`).join(' | '),
  decorators: [{ name: '@column' }],
})

const jsonOf = (type: string, source: string) => ({
  tsType: type,
  decorators: [{ name: '@column' }],
  imports: [{ source, typeImports: [type] }],
})

export default {
  tables: {
    users: { columns: { email: citext } },
    forms: {
      columns: {
        status: enumOf('draft', 'published'),
        schema: jsonOf('FormSchemaDocument', '#types/form_schema'),
      },
    },
    responses: { columns: { data: jsonOf('ResponseData', '#types/json') } },
    user_roles: { columns: { role: enumOf('superadmin', 'backoffice') } },
    audit_logs: { columns: { metadata: jsonOf('JsonObject', '#types/json') } },
  },
} satisfies SchemaRules
