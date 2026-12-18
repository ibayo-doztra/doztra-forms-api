import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import type { FormSchemaDocument } from '#types/form_schema'

const SCHEMA: FormSchemaDocument = {
  fields: [
    { id: 'f_nom', type: 'short_text', label: 'Nom', required: true, placeholder: 'Votre nom' },
    {
      id: 'f_choix',
      type: 'multiple_choice',
      label: 'Choix',
      required: false,
      options: ['A', 'B'],
      allowOther: true,
      otherLabel: 'Autre',
      visibleIf: { fieldId: 'f_nom', operator: 'is_not_empty' },
    },
  ],
  branding: { logoPath: null, backgroundPath: null },
  settings: {
    access: { visibility: 'link_only', closeAt: '2027-06-30T18:00:00.000Z', captcha: false },
    submission: {
      confirmationMessage: 'Merci !',
      redirectUrl: 'https://exemple.fr/merci',
      allowMultiple: false,
      maxResponses: 50,
    },
    notifications: {
      emailOnSubmit: true,
      notifyEmail: 'createur@example.com',
      webhookUrl: 'https://hooks.example/secret-token',
    },
  },
}

const NOT_FOUND = { errors: [{ message: 'Ressource introuvable.' }] }

test.group('public.forms.show', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  const published = () => FormFactory.with('owner').apply('published')

  test('formulaire publié : clés figées, sans données sensibles', async ({ client, assert }) => {
    const owner = await UserFactory.create()
    const form = await FormFactory.merge({
      ownerId: owner.id,
      title: 'Inscriptions',
      description: '<p>Bienvenue</p>',
      schema: SCHEMA,
    })
      .apply('published')
      .with('secret', 1, (secret) => secret.merge({ accessPassword: 'ouvre-toi' }))
      .create()

    const response = await client.get(`/api/v1/public/forms/${form.id}`)

    response.assertStatus(200)
    const { submissionToken, ...rest } = (response.body() as any).data
    assert.isString(submissionToken)
    assert.notInclude(submissionToken, form.id)
    assert.deepEqual({ data: rest }, {
      data: {
        id: form.id,
        title: 'Inscriptions',
        description: '<p>Bienvenue</p>',
        schema: {
          fields: SCHEMA.fields,
          branding: { logoUrl: null, backgroundUrl: null },
        },
        passwordRequired: true,
        closeAt: '2027-06-30T18:00:00.000Z',
      },
    } as any)

    const raw = JSON.stringify(response.body())
    for (const secret of [
      owner.id,
      owner.email,
      'ouvre-toi',
      'createur@example.com',
      'secret-token',
      'redirectUrl',
      'maxResponses',
      'ownerId',
      'status',
    ]) {
      assert.notInclude(raw, secret)
    }
  })

  test('sans mot de passe ni réglages : passwordRequired faux, closeAt nul', async ({
    client,
    assert,
  }) => {
    const form = await published()
      .merge({ schema: { fields: [] } })
      .create()

    const response = await client.get(`/api/v1/public/forms/${form.id}`)

    response.assertStatus(200)
    const { data } = response.body() as { data: { passwordRequired: boolean; closeAt: unknown } }
    assert.isFalse(data.passwordRequired)
    assert.isNull(data.closeAt)
  })

  test('images de marque : URL d’affichage seulement, jamais le chemin', async ({
    client,
    assert,
  }) => {
    const form = await published().create()
    form.schema = {
      fields: [],
      branding: { logoPath: `${form.ownerId}/${form.id}/logo-1-abc.png`, backgroundPath: null },
    }
    await form.save()

    const response = await client.get(`/api/v1/public/forms/${form.id}`)

    const { branding } = (response.body() as { data: { schema: { branding: any } } }).data.schema
    assert.deepEqual(Object.keys(branding).sort(), ['backgroundUrl', 'logoUrl'])
    assert.equal(branding.logoUrl, `/uploads/${form.ownerId}/${form.id}/logo-1-abc.png`)
    assert.isNull(branding.backgroundUrl)
  })

  test('schéma abîmé en base : les champs invalides sont écartés, pas d’erreur', async ({
    client,
    assert,
  }) => {
    const form = await published().create()
    form.schema = {
      fields: [
        { id: 'ok', type: 'email', label: 'Email', required: true },
        { id: 'ko', type: 'inconnu', label: 'X' },
      ],
    } as any
    await form.save()

    const response = await client.get(`/api/v1/public/forms/${form.id}`)

    response.assertStatus(200)
    const { fields } = (response.body() as { data: { schema: { fields: any[] } } }).data.schema
    assert.deepEqual(
      fields.map(({ id }) => id),
      ['ok']
    )
  })

  test('même 404 pour un brouillon, un id inconnu ou mal formé: {$self}')
    .with(['brouillon', 'inconnu', 'mal formé'])
    .run(async ({ client, assert }, kind) => {
      const draft = await FormFactory.with('owner').create()
      const id = {
        'brouillon': draft.id,
        'inconnu': '00000000-0000-4000-8000-000000000000',
        'mal formé': "1' or '1'='1",
      }[kind]!

      const response = await client.get(`/api/v1/public/forms/${encodeURIComponent(id)}`)

      response.assertStatus(404)
      assert.deepEqual(response.body(), NOT_FOUND as any)
    })

  test('le propriétaire connecté ne voit pas non plus son brouillon ici', async ({ client }) => {
    const owner = await UserFactory.create()
    const draft = await FormFactory.merge({ ownerId: owner.id }).create()

    const response = await client.get(`/api/v1/public/forms/${draft.id}`).loginAs(owner)

    response.assertStatus(404)
  })

  test('n’est pas indexable par les moteurs de recherche', async ({ client }) => {
    const form = await published().create()

    const response = await client.get(`/api/v1/public/forms/${form.id}`)

    response.assertHeader('x-robots-tag', 'noindex, nofollow')
  })
})
