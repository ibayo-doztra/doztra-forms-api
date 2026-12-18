import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Form from '#models/form'
import { UserFactory } from '#database/factories/user_factory'
import { FORM_TEMPLATES } from '#data/form_templates'
import { formSchemaValidator } from '#validators/form_schema'

/**
 * GET et POST /forms partagent leur chemin : le type de la réponse est l'union des deux.
 */
function createdId(response: { body(): unknown }): string {
  return (response.body() as { data: { id: string } }).data.id
}

test.group('forms.store', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('crée un formulaire vide en brouillon, à mon nom', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client.post('/api/v1/forms').loginAs(user)

    response.assertStatus(201)
    const { data } = response.body() as { data: Record<string, string> }
    assert.equal(data.title, 'Nouveau formulaire')
    assert.equal(data.status, 'draft')
    const form = await Form.findOrFail(data.id)
    assert.equal(form.ownerId, user.id)
    assert.deepEqual(form.schema, { fields: [] })
  })

  test('ignore un propriétaire ou un statut envoyés dans le corps', async ({ client, assert }) => {
    const [user, other] = await UserFactory.createMany(2)

    const response = await client
      .post('/api/v1/forms')
      .json({ ownerId: other.id, owner_id: other.id, status: 'published' })
      .loginAs(user)

    response.assertStatus(201)
    const form = await Form.findOrFail(createdId(response))
    assert.equal(form.ownerId, user.id)
    assert.equal(form.status, 'draft')
  })

  test('refuse un visiteur sans session', async ({ client, assert }) => {
    const response = await client.post('/api/v1/forms')

    response.assertStatus(401)
    assert.lengthOf(await Form.all(), 0)
  })
})

test.group('forms.store_from_template', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('copie un modèle avec de nouveaux identifiants de champ', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const template = FORM_TEMPLATES.find((candidate) =>
      candidate.fields.some((field) => field.visibleIf)
    )!

    const response = await client
      .post('/api/v1/forms/from-template')
      .json({ slug: template.slug })
      .loginAs(user)

    response.assertStatus(201)
    const form = await Form.findOrFail(createdId(response))
    assert.equal(form.ownerId, user.id)
    assert.equal(form.title, template.title)
    assert.equal(form.description, template.description)
    assert.equal(form.status, 'draft')
    assert.lengthOf(form.schema.fields, template.fields.length)
    assert.deepEqual(
      form.schema.fields.map((field) => field.label),
      template.fields.map((field) => field.label)
    )
    const templateIds = new Set(template.fields.map((field) => field.id))
    const ids = form.schema.fields.map((field) => field.id)
    assert.isTrue(ids.every((id) => !templateIds.has(id)))
    // Une règle de visibilité pointe vers le nouvel identifiant du champ cible.
    for (const field of form.schema.fields.filter((candidate) => candidate.visibleIf)) {
      assert.include(ids, field.visibleIf!.fieldId)
    }
    assert.equal(form.schema.settings?.access.visibility, 'public')
  })

  test('deux copies du même modèle ne partagent aucun identifiant', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const slug = FORM_TEMPLATES[0].slug

    const first = await client.post('/api/v1/forms/from-template').json({ slug }).loginAs(user)
    const second = await client.post('/api/v1/forms/from-template').json({ slug }).loginAs(user)

    const [a, b] = await Promise.all([
      Form.findOrFail(createdId(first)),
      Form.findOrFail(createdId(second)),
    ])
    const idsOfA = new Set(a.schema.fields.map((field) => field.id))
    assert.isTrue(b.schema.fields.every((field) => !idsOfA.has(field.id)))
  })

  test('refuse un modèle inconnu (422)', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/api/v1/forms/from-template')
      .json({ slug: 'inexistant' })
      .loginAs(user)

    response.assertStatus(422)
    assert.lengthOf(await Form.all(), 0)
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const response = await client
      .post('/api/v1/forms/from-template')
      .json({ slug: FORM_TEMPLATES[0].slug })

    response.assertStatus(401)
  })

  test('chaque modèle est un schéma valide')
    .with(() => FORM_TEMPLATES.map((template) => template.slug))
    .run(async ({ assert }, slug) => {
      const template = FORM_TEMPLATES.find((candidate) => candidate.slug === slug)!
      const [error] = await formSchemaValidator.tryValidate({ fields: template.fields })
      assert.isNull(error)
    })
})
