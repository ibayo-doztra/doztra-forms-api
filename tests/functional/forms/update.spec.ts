import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Form from '#models/form'
import FormSecret from '#models/form_secret'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'

const settings = (password = '') => ({
  access: { visibility: 'public', password, closeAt: null, captcha: false },
  submission: {
    confirmationMessage: 'Merci !',
    redirectUrl: '',
    allowMultiple: true,
    maxResponses: null,
  },
  notifications: { emailOnSubmit: false, notifyEmail: '', webhookUrl: '' },
})

const payload = (overrides: Record<string, unknown> = {}) => ({
  title: '  Inscription 2027  ',
  description: '<p>Bienvenue</p>',
  schema: {
    fields: [{ id: 'f1', type: 'short_text', label: 'Nom', required: true }],
    settings: settings('ouvre-toi'),
  },
  ...overrides,
})

function editorData(response: { body(): unknown }) {
  return (response.body() as { data: { title: string; schema: any } }).data
}

test.group('forms.update', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('enregistre titre, description et schéma ; le mot de passe va dans form_secrets', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const response = await client.put(`/api/v1/forms/${form.id}`).json(payload()).loginAs(user)

    response.assertStatus(200)
    assert.equal(editorData(response).title, 'Inscription 2027')
    assert.equal(editorData(response).schema.settings.access.password, 'ouvre-toi')
    await form.refresh()
    assert.equal(form.title, 'Inscription 2027')
    assert.equal(form.description, '<p>Bienvenue</p>')
    assert.deepEqual(form.schema.fields, [
      { id: 'f1', type: 'short_text', label: 'Nom', required: true },
    ])
    // Règle 4 : jamais de mot de passe dans forms.schema.
    assert.notInclude(JSON.stringify(form.schema), 'ouvre-toi')
    const secret = await FormSecret.findOrFail(form.id)
    assert.equal(secret.accessPassword, 'ouvre-toi')
  })

  test('change le mot de passe existant, et le retire quand il est vidé', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).with('secret').create()

    await client
      .put(`/api/v1/forms/${form.id}`)
      .json(payload({ schema: { fields: [], settings: settings('nouveau') } }))
      .loginAs(user)
    const secret = await FormSecret.findOrFail(form.id)
    assert.equal(secret.accessPassword, 'nouveau')

    const cleared = await client
      .put(`/api/v1/forms/${form.id}`)
      .json(payload({ schema: { fields: [], settings: settings('') } }))
      .loginAs(user)

    cleared.assertStatus(200)
    assert.isNull(await FormSecret.find(form.id))
    assert.equal(editorData(cleared).schema.settings.access.password, '')
  })

  test('accepte les chaînes vides envoyées par l’éditeur (parité avec Zod)', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const response = await client
      .put(`/api/v1/forms/${form.id}`)
      .json(
        payload({
          description: '',
          schema: {
            fields: [
              {
                id: 'f1',
                type: 'short_text',
                label: '',
                placeholder: '',
                visibleIf: { fieldId: '', operator: 'equals', value: '' },
              },
            ],
            settings: settings(''),
          },
        })
      )
      .loginAs(user)

    response.assertStatus(200)
    await form.refresh()
    assert.equal(form.description, '')
    assert.deepEqual(form.schema.fields[0].visibleIf, {
      fieldId: '',
      operator: 'equals',
      value: '',
    })
    assert.equal(form.schema.fields[0].label, '')
  })

  test('assainit la description ; le message de confirmation reste du texte brut', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()
    const base = settings()

    const response = await client
      .put(`/api/v1/forms/${form.id}`)
      .json(
        payload({
          description:
            '<p onclick="alert(1)">Bienvenue <a href="javascript:alert(1)">ici</a></p><script>alert(2)</script>',
          schema: {
            fields: [],
            settings: {
              ...base,
              submission: {
                ...base.submission,
                confirmationMessage: 'Merci, A & B < C',
              },
            },
          },
        })
      )
      .loginAs(user)

    response.assertStatus(200)
    await form.refresh()
    assert.equal(
      form.description,
      '<p>Bienvenue <a target="_blank" rel="noopener noreferrer nofollow">ici</a></p>'
    )
    assert.equal(form.schema.settings?.submission.confirmationMessage, 'Merci, A & B < C')
    assert.equal(
      editorData(response).schema.settings.submission.confirmationMessage,
      'Merci, A & B < C'
    )
  })

  test('enregistrements successifs : la description ne s’échappe pas en cascade', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()
    let description = '<p>R&amp;D &lt;2027&gt; « été »</p>'

    for (let save = 0; save < 3; save++) {
      const response = await client
        .put(`/api/v1/forms/${form.id}`)
        .json(payload({ description }))
        .loginAs(user)
      response.assertStatus(200)
      description = (response.body() as { data: { description: string } }).data.description
    }

    assert.equal(description, '<p>R&amp;D &lt;2027&gt; « été »</p>')
  })

  test('refuse une URL de redirection ou de webhook qui n’est pas http(s) (422): {$self}')
    .with(['javascript:alert(1)', 'data:text/html,x', 'ftp://exemple.fr', '//exemple.fr'])
    .run(async ({ client, assert }, url) => {
      const user = await UserFactory.create()
      const form = await FormFactory.merge({ ownerId: user.id }).create()
      const before = form.schema
      const base = settings()

      for (const next of [
        { ...base, submission: { ...base.submission, redirectUrl: url } },
        { ...base, notifications: { ...base.notifications, webhookUrl: url } },
      ]) {
        const response = await client
          .put(`/api/v1/forms/${form.id}`)
          .json(payload({ schema: { fields: [], settings: next } }))
          .loginAs(user)
        response.assertStatus(422)
      }
      await form.refresh()
      assert.deepEqual(form.schema, before)
    })

  test('garde la marque enregistrée, jamais celle du corps', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({
      ownerId: user.id,
      schema: { fields: [], branding: { logoPath: 'forms/a/logo.png', backgroundPath: null } },
    } as any).create()

    await client
      .put(`/api/v1/forms/${form.id}`)
      .json(
        payload({
          schema: {
            fields: [],
            branding: {
              logoPath: 'forms/autre-formulaire/logo.png',
              logoUrl: 'https://x.test/a.png',
            },
          },
        })
      )
      .loginAs(user)

    await form.refresh()
    assert.deepEqual(form.schema.branding, { logoPath: 'forms/a/logo.png', backgroundPath: null })
  })

  test('aller-retour de l’éditeur : le schéma lu (logo en URL relative) se réenregistre', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({
      ownerId: user.id,
      schema: {
        fields: [{ id: 'f1', type: 'short_text', label: 'Nom', required: false }],
        branding: { logoPath: `${user.id}/x/logo-1-ab.png`, backgroundPath: null },
      },
    } as any).create()
    const shown = await client.get(`/api/v1/forms/${form.id}`).loginAs(user)
    const read = editorData(shown)
    assert.match(read.schema.branding.logoUrl, /^\/uploads\//)

    const saved = await client
      .put(`/api/v1/forms/${form.id}`)
      .json({ title: 'Renommé', description: '', schema: read.schema })
      .loginAs(user)

    saved.assertStatus(200)
    await form.refresh()
    assert.equal(form.title, 'Renommé')
    assert.deepEqual(form.schema.branding, {
      logoPath: `${user.id}/x/logo-1-ab.png`,
      backgroundPath: null,
    })
  })

  test('la marque du corps n’est pas validée : n’importe quelle forme est ignorée', async ({
    client,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const response = await client
      .put(`/api/v1/forms/${form.id}`)
      .json(payload({ schema: { fields: [], branding: 'pas un objet' } }) as any)
      .loginAs(user)

    response.assertStatus(200)
  })

  test('sans marque enregistrée, la marque du corps est ignorée', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({
      ownerId: user.id,
      schema: { fields: [] },
    } as any).create()

    await client
      .put(`/api/v1/forms/${form.id}`)
      .json(payload({ schema: { fields: [], branding: { logoPath: 'forms/autre/logo.png' } } }))
      .loginAs(user)

    await form.refresh()
    assert.notProperty(form.schema, 'branding')
  })

  test('ne change ni le propriétaire ni le statut', async ({ client, assert }) => {
    const [user, other] = await UserFactory.createMany(2)
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    await client
      .put(`/api/v1/forms/${form.id}`)
      .json(payload({ ownerId: other.id, status: 'published' }))
      .loginAs(user)

    await form.refresh()
    assert.equal(form.ownerId, user.id)
    assert.equal(form.status, 'draft')
  })

  test('le formulaire d’un autre est introuvable (404) et reste intact', async ({
    client,
    assert,
  }) => {
    const [user, other] = await UserFactory.createMany(2)
    const form = await FormFactory.merge({ ownerId: other.id, title: 'À moi' }).create()

    const response = await client.put(`/api/v1/forms/${form.id}`).json(payload()).loginAs(user)

    response.assertStatus(404)
    await form.refresh()
    assert.equal(form.title, 'À moi')
    assert.isNull(await FormSecret.find(form.id))
  })

  test('refuse un document invalide (422) sans rien enregistrer', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id, title: 'Avant' }).create()

    for (const invalid of [
      payload({ title: '   ' }),
      payload({ title: 'x'.repeat(201) }),
      payload({ description: 'x'.repeat(10_001) }),
      payload({ schema: { fields: [{ id: 'f1', type: 'signature' }] } }),
      payload({ schema: undefined }),
    ]) {
      const response = await client.put(`/api/v1/forms/${form.id}`).json(invalid).loginAs(user)
      response.assertStatus(422)
    }

    await form.refresh()
    assert.equal(form.title, 'Avant')
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const response = await client.put(`/api/v1/forms/${form.id}`).json(payload())

    response.assertStatus(401)
  })

  test('refuse une écriture depuis une autre origine', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id, title: 'Avant' }).create()

    const response = await client
      .put(`/api/v1/forms/${form.id}`)
      .header('Origin', 'https://attaquant.example')
      .json(payload())
      .loginAs(user)

    response.assertStatus(403)
    const unchanged = await Form.findOrFail(form.id)
    assert.equal(unchanged.title, 'Avant')
  })
})
