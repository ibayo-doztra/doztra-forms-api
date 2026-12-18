import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Response from '#models/response'
import { FormFactory } from '#database/factories/form_factory'
import type { FormSchemaDocument, FormSettings } from '#types/form_schema'
import { asHuman } from '#tests/helpers/public_form'

const FIELDS: FormSchemaDocument['fields'] = [
  { id: 'nom', type: 'short_text', label: 'Nom', required: true },
  { id: 'mail', type: 'email', label: 'Email', required: false },
  {
    id: 'vient',
    type: 'multiple_choice',
    label: 'Venez-vous ?',
    required: true,
    options: ['Oui', 'Non'],
  },
  {
    id: 'avec',
    type: 'short_text',
    label: 'Accompagnants',
    required: true,
    visibleIf: { fieldId: 'vient', operator: 'equals', value: 'Oui' },
  },
]

function settings(overrides: Partial<FormSettings['access'] & FormSettings['submission']> = {}) {
  const { closeAt = null, maxResponses = null, ...rest } = overrides
  return {
    access: { visibility: 'public' as const, closeAt, captcha: false },
    submission: {
      confirmationMessage: 'Merci, à bientôt !',
      redirectUrl: 'https://exemple.fr/merci',
      allowMultiple: true,
      maxResponses,
      ...rest,
    },
    notifications: { emailOnSubmit: false, notifyEmail: '', webhookUrl: '' },
  } as FormSettings
}

async function publishedForm(
  options: { settings?: FormSettings; password?: string; status?: 'draft' | 'published' } = {}
) {
  let builder = FormFactory.with('owner').merge({
    status: options.status ?? 'published',
    schema: { fields: FIELDS, settings: options.settings ?? settings() },
  })
  if (options.password) {
    builder = builder.with('secret', 1, (secret) =>
      secret.merge({ accessPassword: options.password! })
    )
  }
  return builder.create()
}

const VALID = { nom: '  Ada  ', vient: 'Non' }

const url = (id: string) => `/api/v1/public/forms/${id}/responses`
const messageOf = (response: { body(): unknown }) =>
  (response.body() as { errors: { message: string }[] }).errors[0].message
async function countFor(formId: string) {
  const responses = await Response.query().where('form_id', formId)
  return responses.length
}

test.group('public.forms.responses.store', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('enregistre la réponse sans compte et renvoie le message de confirmation', async ({
    client,
    assert,
  }) => {
    const form = await publishedForm()

    const response = await client.post(url(form.id)).json({
      ...asHuman(form.id),
      data: { ...VALID, mail: 'ada@example.com', inconnu: 'x', avec: 'deux' },
    })

    response.assertStatus(201)
    response.assertBody({
      data: { confirmationMessage: 'Merci, à bientôt !', redirectUrl: 'https://exemple.fr/merci' },
    })
    const [saved] = await Response.query().where('form_id', form.id)
    // Texte sans espaces autour ; clé inconnue et champ masqué écartés.
    assert.deepEqual(saved.data, { nom: 'Ada', mail: 'ada@example.com', vient: 'Non' })
  })

  test('sans réglages : message par défaut, pas de redirection', async ({ client }) => {
    const form = await FormFactory.with('owner')
      .apply('published')
      .merge({ schema: { fields: FIELDS } })
      .create()

    const response = await client.post(url(form.id)).json({ ...asHuman(form.id), data: VALID })

    response.assertStatus(201)
    response.assertBody({
      data: { confirmationMessage: 'Merci pour votre réponse !', redirectUrl: null },
    })
  })

  test('même 404 pour un brouillon, un id inconnu ou mal formé: {$self}')
    .with(['brouillon', 'inconnu', 'mal formé'])
    .run(async ({ client, assert }, kind) => {
      const draft = await publishedForm({ status: 'draft' })
      const id = {
        'brouillon': draft.id,
        'inconnu': '00000000-0000-4000-8000-000000000000',
        'mal formé': 'pas-un-uuid',
      }[kind]!

      const response = await client.post(url(id)).json({ ...asHuman(id), data: VALID })

      response.assertStatus(404)
      assert.equal(messageOf(response), 'Ressource introuvable.')
      assert.equal(await countFor(draft.id), 0)
    })

  test('formulaire fermé : refusé', async ({ client, assert }) => {
    const form = await publishedForm({
      settings: settings({ closeAt: new Date(Date.now() - 60_000).toISOString() }),
    })

    const response = await client.post(url(form.id)).json({ ...asHuman(form.id), data: VALID })

    response.assertStatus(403)
    assert.equal(messageOf(response), 'Ce formulaire est fermé aux nouvelles réponses.')
    assert.equal(await countFor(form.id), 0)
  })

  test('date de fermeture à venir : accepté', async ({ client }) => {
    const form = await publishedForm({
      settings: settings({ closeAt: new Date(Date.now() + 3_600_000).toISOString() }),
    })

    const response = await client.post(url(form.id)).json({ ...asHuman(form.id), data: VALID })

    response.assertStatus(201)
  })

  test('mot de passe : absent ou faux refusé, bon accepté', async ({ client, assert }) => {
    const form = await publishedForm({ password: 'ouvre-toi' })

    // Les espaces autour sont retirés par le bodyparser, ici comme à l'enregistrement du secret.
    for (const password of [undefined, '', 'Ouvre-toi', 'ouvre-toi2']) {
      const response = await client
        .post(url(form.id))
        .json({ ...asHuman(form.id), data: VALID, password })
      response.assertStatus(403)
      assert.equal(messageOf(response), 'Mot de passe incorrect.')
    }
    const ok = await client
      .post(url(form.id))
      .json({ ...asHuman(form.id), data: VALID, password: 'ouvre-toi' })

    ok.assertStatus(201)
    assert.equal(await countFor(form.id), 1)
  })

  test('plafond atteint : refusé', async ({ client, assert }) => {
    const form = await publishedForm({ settings: settings({ maxResponses: 2 }) })
    await Response.createMany([
      { formId: form.id, data: {} },
      { formId: form.id, data: {} },
    ])

    const response = await client.post(url(form.id)).json({ ...asHuman(form.id), data: VALID })

    response.assertStatus(403)
    assert.equal(messageOf(response), 'Le nombre maximum de réponses a été atteint.')
    assert.equal(await countFor(form.id), 2)
  })

  test('données invalides : un seul message, rien n’est enregistré', async ({ client, assert }) => {
    const form = await publishedForm()

    const response = await client
      .post(url(form.id))
      .json({ ...asHuman(form.id), data: { nom: '', mail: 'pas-un-email', vient: 'Oui' } })

    response.assertStatus(422)
    assert.equal(
      messageOf(response),
      'Données invalides : Nom (Requis), Email (Email invalide), Accompagnants (Requis).'
    )
    assert.equal(await countFor(form.id), 0)
  })

  test('champ requis manquant : refusé', async ({ client, assert }) => {
    const form = await publishedForm()

    const response = await client
      .post(url(form.id))
      .json({ ...asHuman(form.id), data: { vient: 'Non' } })

    response.assertStatus(422)
    assert.equal(messageOf(response), 'Données invalides : Nom (Requis).')
    assert.equal(await countFor(form.id), 0)
  })

  test('champ masqué : jamais exigé, sa valeur n’est pas enregistrée', async ({
    client,
    assert,
  }) => {
    const form = await publishedForm()

    // « Accompagnants » est requis mais visible seulement si « Venez-vous ? » vaut « Oui ».
    const hidden = await client
      .post(url(form.id))
      .json({ ...asHuman(form.id), data: { nom: 'Ada', vient: 'Non', avec: 'trois' } })
    const shown = await client
      .post(url(form.id))
      .json({ ...asHuman(form.id), data: { nom: 'Ada', vient: 'Oui' } })

    hidden.assertStatus(201)
    shown.assertStatus(422)
    assert.equal(messageOf(shown), 'Données invalides : Accompagnants (Requis).')
    const [saved] = await Response.query().where('form_id', form.id)
    assert.deepEqual(saved.data, { nom: 'Ada', vient: 'Non' })
  })

  test('email invalide : refusé', async ({ client, assert }) => {
    const form = await publishedForm()

    const response = await client
      .post(url(form.id))
      .json({ ...asHuman(form.id), data: { ...VALID, mail: 'ada@' } })

    response.assertStatus(422)
    assert.equal(messageOf(response), 'Données invalides : Email (Email invalide).')
    assert.equal(await countFor(form.id), 0)
  })

  test('choix hors de la liste : refusé', async ({ client, assert }) => {
    const form = await publishedForm()

    const response = await client
      .post(url(form.id))
      .json({ ...asHuman(form.id), data: { nom: 'Ada', vient: 'Peut-être' } })

    response.assertStatus(422)
    assert.equal(messageOf(response), 'Données invalides : Venez-vous ? (Choix invalide).')
  })

  test('plafond : la dernière place est accordée, la suivante refusée', async ({
    client,
    assert,
  }) => {
    const form = await publishedForm({ settings: settings({ maxResponses: 2 }) })
    await Response.create({ formId: form.id, data: {} })

    const last = await client.post(url(form.id)).json({ ...asHuman(form.id), data: VALID })
    const next = await client.post(url(form.id)).json({ ...asHuman(form.id), data: VALID })

    last.assertStatus(201)
    next.assertStatus(403)
    assert.equal(await countFor(form.id), 2)
  })

  test('date de fermeture illisible : le formulaire reste ouvert', async ({ client }) => {
    const form = await publishedForm({ settings: settings({ closeAt: 'bientôt' }) })

    const response = await client.post(url(form.id)).json({ ...asHuman(form.id), data: VALID })

    response.assertStatus(201)
  })

  test('contrôles dans l’ordre du PRD : {$self}')
    .with([
      'fermé avant mot de passe',
      'mot de passe avant plafond',
      'plafond avant données',
    ] as const)
    .run(async ({ client }, rule) => {
      const past = new Date(Date.now() - 60_000).toISOString()
      const cases = {
        'fermé avant mot de passe': {
          form: { settings: settings({ closeAt: past }), password: 'x' },
          expected: 'Ce formulaire est fermé aux nouvelles réponses.',
        },
        'mot de passe avant plafond': {
          form: { settings: settings({ maxResponses: 1 }), password: 'x' },
          expected: 'Mot de passe incorrect.',
        },
        'plafond avant données': {
          form: { settings: settings({ maxResponses: 1 }) },
          expected: 'Le nombre maximum de réponses a été atteint.',
        },
      } as const
      const { form: options, expected } = cases[rule]
      const form = await publishedForm(options)
      await Response.create({ formId: form.id, data: {} })

      const response = await client
        .post(url(form.id))
        .json({ ...asHuman(form.id), data: { nom: '' }, password: 'faux' })

      response.assertBodyContains({ errors: [{ message: expected }] })
    })

  test('envois simultanés : le plafond n’est jamais dépassé', async ({ client, assert }) => {
    const form = await publishedForm({ settings: settings({ maxResponses: 3 }) })

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        client.post(url(form.id)).json({ ...asHuman(form.id), data: VALID })
      )
    )

    const statuses = responses.map((response) => response.status()).sort()
    assert.deepEqual(statuses, [201, 201, 201, 403, 403, 403, 403, 403, 403, 403])
    assert.equal(await countFor(form.id), 3)
  })

  test('corps mal formé : 422', async ({ client }) => {
    const form = await publishedForm()

    for (const body of [{}, { data: 'texte' }, { data: [] }, { data: VALID, password: 42 }]) {
      const response = await client.post(url(form.id)).json(body as any)
      response.assertStatus(422)
    }
  })

  test('réponse trop volumineuse : 413', async ({ client, assert }) => {
    const form = await publishedForm()

    const response = await client
      .post(url(form.id))
      .json({ ...asHuman(form.id), data: { ...VALID, inconnu: 'x'.repeat(110 * 1024) } })

    response.assertStatus(413)
    assert.equal(messageOf(response), 'La réponse est trop volumineuse.')
  })

  test('refuse un envoi depuis une autre origine', async ({ client, assert }) => {
    const form = await publishedForm()

    const response = await client
      .post(url(form.id))
      .header('Origin', 'https://attaquant.example')
      .json({ ...asHuman(form.id), data: VALID })

    response.assertStatus(403)
    assert.equal(await countFor(form.id), 0)
  })
})
