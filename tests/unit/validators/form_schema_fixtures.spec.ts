import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import app from '@adonisjs/core/services/app'
import { formSchemaValidator } from '#validators/form_schema'

interface Fixture {
  name: string
  description: string
  schema: unknown
}

/**
 * Jeu d'essai partagé avec le frontend (fixtures/form-schemas/README.md) : VineJS doit classer
 * chaque document comme Zod.
 */
function load(kind: 'valid' | 'invalid'): Fixture[] {
  const dir = app.makePath('fixtures', 'form-schemas', kind)
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => {
      const content = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      return { name: file.replace(/\.json$/, ''), ...content }
    })
}

test.group('form_schema : jeu d’essai partagé', () => {
  test('accepte {name}')
    .with(() => load('valid').map(({ name, schema }) => ({ name, schema })))
    .run(async ({ assert }, { schema }) => {
      const [error] = await formSchemaValidator.tryValidate(schema)
      assert.isNull(error, JSON.stringify((error as any)?.messages))
    })

  test('refuse {name}')
    .with(() => load('invalid').map(({ name, schema }) => ({ name, schema })))
    .run(async ({ assert }, { schema }) => {
      const [error] = await formSchemaValidator.tryValidate(schema)
      assert.isNotNull(error)
    })

  test('le jeu d’essai contient des cas des deux sortes', ({ assert }) => {
    assert.isAtLeast(load('valid').length, 5)
    assert.isAtLeast(load('invalid').length, 10)
  })

  test('refuse plus de 500 champs', async ({ assert }) => {
    const fields = Array.from({ length: 501 }, (_, i) => ({ id: `f${i}`, type: 'short_text' }))

    const [error] = await formSchemaValidator.tryValidate({ fields })

    assert.isNotNull(error)
  })
})
