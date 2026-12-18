import { test } from '@japa/runner'
import { errors } from '@vinejs/vine'
import FormSchemaService, { DEFAULT_CONFIRMATION_MESSAGE } from '#services/form_schema_service'

const settings = (access: Record<string, unknown> = {}) => ({
  access,
  submission: {},
  notifications: {},
})

test.group('FormSchemaService.parse (écriture)', () => {
  test('applique les valeurs par défaut du frontend', async ({ assert }) => {
    const { schema, password } = await FormSchemaService.parse({
      fields: [{ id: 'f1', type: 'short_text' }],
      settings: settings(),
    })

    assert.deepEqual(schema, {
      fields: [{ id: 'f1', type: 'short_text', label: '', required: false }],
      settings: {
        access: { visibility: 'public', closeAt: null, captcha: false },
        submission: {
          confirmationMessage: DEFAULT_CONFIRMATION_MESSAGE,
          redirectUrl: '',
          allowMultiple: true,
          maxResponses: null,
        },
        notifications: { emailOnSubmit: false, notifyEmail: '', webhookUrl: '' },
      },
    })
    assert.equal(password, '')
  })

  test('un document vide devient un formulaire sans champ', async ({ assert }) => {
    const { schema } = await FormSchemaService.parse(undefined)

    assert.deepEqual(schema, { fields: [] })
  })

  test('sort le mot de passe du schéma', async ({ assert }) => {
    const { schema, password } = await FormSchemaService.parse({
      settings: settings({ password: 'secret' }),
    })

    assert.equal(password, 'secret')
    assert.notProperty(schema.settings!.access, 'password')
    assert.notInclude(JSON.stringify(schema), 'secret')
  })

  test('ne garde de la marque que les chemins, jamais une URL envoyée par le client', async ({
    assert,
  }) => {
    const { schema } = await FormSchemaService.parse({
      branding: { logoUrl: 'https://ailleurs.example/x.png', logoPath: 'forms/a/logo.png' },
    })

    assert.deepEqual(schema.branding, { logoPath: 'forms/a/logo.png', backgroundPath: null })
  })

  test('retire les clés inconnues', async ({ assert }) => {
    const { schema } = await FormSchemaService.parse({
      fields: [{ id: 'f1', type: 'short_text', label: 'Nom', color: 'red' }],
      extra: true,
    })

    assert.deepEqual(schema, {
      fields: [{ id: 'f1', type: 'short_text', label: 'Nom', required: false }],
    })
  })

  test('conserve les clés facultatives renseignées', async ({ assert }) => {
    const field = {
      id: 'f2',
      type: 'multiple_choice',
      label: 'Choix',
      description: 'Aide',
      placeholder: '…',
      required: true,
      options: ['A', 'B'],
      allowOther: true,
      otherLabel: 'Autre',
      visibleIf: { fieldId: 'f1', operator: 'equals', value: 'Oui' },
    }

    const { schema } = await FormSchemaService.parse({ fields: [field] })

    assert.deepEqual(schema.fields[0], field as any)
  })

  test('refuse un document invalide (erreur de validation, donc 422)', async ({ assert }) => {
    await assert.rejects(
      () => FormSchemaService.parse({ fields: [{ id: 'f1', type: 'signature' }] }),
      errors.E_VALIDATION_ERROR as any
    )
  })
})

test.group('FormSchemaService.safeParse (lecture)', () => {
  test('rend un document valide normalisé, sans mot de passe', async ({ assert }) => {
    const schema = await FormSchemaService.safeParse({
      fields: [{ id: 'f1', type: 'email' }],
      settings: settings({ password: 'ancien' }),
    })

    assert.equal(schema.fields[0].label, '')
    assert.notInclude(JSON.stringify(schema), 'ancien')
  })

  test('document abîmé : garde les champs valides, perd le reste', async ({ assert }) => {
    const schema = await FormSchemaService.safeParse({
      fields: [
        { id: 'ok', type: 'short_text', label: 'Nom' },
        { id: 'ko', type: 'signature' },
        'pas un champ',
        { id: 'ok2', type: 'rating', max: 5 },
      ],
      settings: { access: 'cassé' },
    })

    assert.deepEqual(schema, {
      fields: [
        { id: 'ok', type: 'short_text', label: 'Nom', required: false },
        { id: 'ok2', type: 'rating', label: '', required: false, max: 5 },
      ],
    })
  })

  test('ne lève jamais, même sur une valeur absurde', async ({ assert }) => {
    for (const stored of [null, undefined, 'texte', 42, [], { fields: 'non' }]) {
      assert.deepEqual(await FormSchemaService.safeParse(stored), { fields: [] })
    }
  })
})

test.group('FormSchemaService.publicSafe', () => {
  test('ne rend que les champs et les fichiers de marque', async ({ assert }) => {
    const { schema } = await FormSchemaService.parse({
      fields: [{ id: 'f1', type: 'short_text', label: 'Nom', required: true }],
      branding: { logoPath: 'forms/a/logo.png' },
      settings: {
        access: { password: 'secret', closeAt: null },
        submission: { redirectUrl: 'https://exemple.fr' },
        notifications: {
          notifyEmail: 'createur@exemple.fr',
          webhookUrl: 'https://hook.exemple.fr',
        },
      },
    })

    const publicSchema = FormSchemaService.publicSafe(schema)

    assert.deepEqual(Object.keys(publicSchema).sort(), ['branding', 'fields'])
    assert.deepEqual(publicSchema.branding, { logoPath: 'forms/a/logo.png', backgroundPath: null })
    assert.deepEqual(publicSchema.fields, schema.fields)
    for (const secret of ['secret', 'createur@exemple.fr', 'hook.exemple.fr']) {
      assert.notInclude(JSON.stringify(publicSchema), secret)
    }
  })
})
