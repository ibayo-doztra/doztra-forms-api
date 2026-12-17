import { test } from '@japa/runner'
import { ESLint } from 'eslint'

/**
 * Les règles de eslint.config.js qui protègent des affectations de masse et du SQL interpolé.
 */
async function restrictedSyntax(code: string): Promise<string[]> {
  const eslint = new ESLint()
  const [result] = await eslint.lintText(code, { filePath: 'app/controllers/exemple.ts' })
  return result.messages
    .filter((message) => message.ruleId === 'no-restricted-syntax')
    .map((message) => message.message)
}

test.group('lint (règles du projet)', () => {
  test('refuse request.all() ou request.body() passé à un modèle', async ({ assert }) => {
    const messages = await restrictedSyntax(`
      declare const Form: any
      declare const form: any
      declare const request: any
      declare const ctx: any
      export async function a() {
        await Form.create(request.all())
        form.merge({ ...request.body(), ownerId: 1 })
        await Form.updateOrCreate({}, ctx.request.only(['title']))
      }
    `)

    assert.lengthOf(messages, 3)
    assert.match(messages[0], /Affectation de masse/)
  })

  test('refuse une valeur interpolée ou concaténée dans du SQL brut', async ({ assert }) => {
    const messages = await restrictedSyntax(`
      declare const db: any
      declare const query: any
      export async function a(q: string) {
        await db.rawQuery(\`select * from forms where title ilike '%\${q}%'\`)
        query.whereRaw('title = ' + q)
      }
    `)

    assert.lengthOf(messages, 2)
    assert.match(messages[0], /paramètres liés/)
  })

  test('accepte la sortie d’un validateur et les paramètres liés', async ({ assert }) => {
    const messages = await restrictedSyntax(`
      declare const Form: any
      declare const db: any
      declare const request: any
      declare const validator: any
      export async function a(q: string) {
        const payload = await request.validateUsing(validator)
        await Form.create(payload)
        await db.rawQuery('select * from forms where title ilike ?', [q])
        await db.raw(\`count(*)::int as total\`)
      }
    `)

    assert.deepEqual(messages, [])
  })
})
