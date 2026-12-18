import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import AuditLog from '#models/audit_log'
import Form from '#models/form'
import Response from '#models/response'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import { grantBackoffice } from '#tests/helpers/backoffice'

const BASE = '/api/v1/backoffice/forms'
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

function staff(level: 'read' | 'write' | 'delete') {
  return UserFactory.create().then((user) =>
    grantBackoffice(user, 'backoffice', {
      [`forms${level[0].toUpperCase()}${level.slice(1)}`]: true,
    })
  )
}

type Row = {
  id: string
  title: string
  status: string
  ownerId: string
  ownerEmail: string
  responseCount: number
}

const rowsOf = (response: { body(): unknown }) => (response.body() as { data: Row[] }).data

test.group('backoffice.forms.index', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('formulaires de tous les créateurs, email du propriétaire, réponses', async ({
    client,
    assert,
  }) => {
    const reader = await staff('read')
    const awa = await UserFactory.merge({ email: 'awa@example.com' }).create()
    const form = await FormFactory.merge({ ownerId: awa.id }).with('responses', 2).create()
    await FormFactory.with('owner').create()

    const response = await client.get(BASE).loginAs(reader)

    response.assertStatus(200)
    const rows = rowsOf(response)
    assert.lengthOf(rows, 2)
    const row = rows.find(({ id }) => id === form.id)!
    assert.deepEqual(Object.keys(row).sort(), [
      'createdAt',
      'id',
      'ownerEmail',
      'ownerId',
      'responseCount',
      'status',
      'title',
      'updatedAt',
    ])
    assert.equal(row.ownerEmail, 'awa@example.com')
    assert.equal(row.ownerId, awa.id)
    assert.equal(row.responseCount, 2)
  })

  test('recherche (titre ou email) et filtre de statut, paginés', async ({ client, assert }) => {
    const reader = await staff('read')
    const awa = await UserFactory.merge({ email: 'awa@example.com' }).create()
    await FormFactory.merge({ ownerId: awa.id, title: 'Sondage' }).create()
    await FormFactory.merge({ title: 'Inscription 100%' }).with('owner').apply('published').create()
    await FormFactory.merge({ title: 'Autre' }).with('owner').apply('published').create()

    const byEmail = await client.get(BASE).qs({ search: 'AWA@' }).loginAs(reader)
    const joker = await client.get(BASE).qs({ search: '100%' }).loginAs(reader)
    const published = await client.get(BASE).qs({ status: 'published', perPage: 1 }).loginAs(reader)

    assert.deepEqual(
      rowsOf(byEmail).map(({ title }) => title),
      ['Sondage']
    )
    assert.deepEqual(
      rowsOf(joker).map(({ title }) => title),
      ['Inscription 100%']
    )
    assert.lengthOf(rowsOf(published), 1)
    assert.equal((published.body() as { metadata: { total: number } }).metadata.total, 2)
  })

  test('paramètres invalides : 422', async ({ client }) => {
    const reader = await staff('read')

    for (const qs of [{ status: 'archived' }, { perPage: 500 }]) {
      const response = await client
        .get(BASE)
        .qs(qs as any)
        .loginAs(reader)
      response.assertStatus(422)
    }
  })

  test('sans forms.read : 403 ; sans session : 401', async ({ client }) => {
    const writer = await staff('write')

    const forbidden = await client.get(BASE).loginAs(writer)
    const anonymous = await client.get(BASE)

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
  })
})

test.group('backoffice.forms.update_status', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('publie le formulaire d’un autre, tracé avec l’avant et l’après', async ({
    client,
    assert,
  }) => {
    const writer = await staff('write')
    const form = await FormFactory.with('owner').create()

    const response = await client
      .patch(`${BASE}/${form.id}/status`)
      .json({ status: 'published' })
      .loginAs(writer)

    response.assertStatus(200)
    const row = (response.body() as { data: Row }).data
    assert.equal(row.status, 'published')
    assert.equal(row.id, form.id)
    await form.refresh()
    assert.equal(form.status, 'published')
    const [log] = await AuditLog.query().where('action', 'forms.status')
    assert.equal(log.actorId, writer.id)
    assert.equal(log.targetType, 'form')
    assert.equal(log.targetId, form.id)
    assert.deepInclude(log.metadata, { from: 'draft', to: 'published', ownerId: form.ownerId })
  })

  test('statut inchangé : 200 sans ligne d’audit', async ({ client, assert }) => {
    const writer = await staff('write')
    const form = await FormFactory.with('owner').create()

    const response = await client
      .patch(`${BASE}/${form.id}/status`)
      .json({ status: 'draft' })
      .loginAs(writer)

    response.assertStatus(200)
    assert.lengthOf(await AuditLog.all(), 0)
  })

  test('statut invalide : 422 ; inconnu : 404', async ({ client, assert }) => {
    const writer = await staff('write')
    const form = await FormFactory.with('owner').create()

    const invalid = await client
      .patch(`${BASE}/${form.id}/status`)
      .json({ status: 'archived' } as any)
      .loginAs(writer)
    const unknown = await client
      .patch(`${BASE}/${UNKNOWN_ID}/status`)
      .json({ status: 'published' })
      .loginAs(writer)
    const malformed = await client
      .patch(`${BASE}/pas-un-uuid/status`)
      .json({ status: 'published' })
      .loginAs(writer)

    invalid.assertStatus(422)
    unknown.assertStatus(404)
    malformed.assertStatus(404)
    assert.lengthOf(await AuditLog.all(), 0)
  })

  test('sans forms.write : 403 ; sans session : 401', async ({ client, assert }) => {
    const reader = await staff('read')
    const form = await FormFactory.with('owner').create()

    const forbidden = await client
      .patch(`${BASE}/${form.id}/status`)
      .json({ status: 'published' })
      .loginAs(reader)
    const anonymous = await client.patch(`${BASE}/${form.id}/status`).json({ status: 'published' })

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
    await form.refresh()
    assert.equal(form.status, 'draft')
  })
})

test.group('backoffice.forms.destroy', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    drive.fake()
    return () => drive.restore()
  })

  test('supprime le formulaire, ses réponses et ses fichiers ; tracé', async ({
    client,
    assert,
  }) => {
    const deleter = await staff('delete')
    const form = await FormFactory.with('owner').with('responses', 3).create()
    await form.load('owner')
    const file = `${form.ownerId}/${form.id}/logo-1-ab.png`
    await drive.use().put(file, 'png')

    const response = await client.delete(`${BASE}/${form.id}`).loginAs(deleter)

    response.assertStatus(204)
    assert.isNull(await Form.find(form.id))
    assert.lengthOf(await Response.query().where('form_id', form.id), 0)
    assert.isFalse(await drive.use().exists(file))
    const [log] = await AuditLog.query().where('action', 'forms.delete')
    assert.equal(log.targetId, form.id)
    assert.deepEqual(log.metadata, {
      title: form.title,
      ownerId: form.ownerId,
      ownerEmail: form.owner.email,
    })
  })

  test('inconnu : 404, sans audit', async ({ client, assert }) => {
    const deleter = await staff('delete')

    const response = await client.delete(`${BASE}/${UNKNOWN_ID}`).loginAs(deleter)

    response.assertStatus(404)
    assert.lengthOf(await AuditLog.all(), 0)
  })

  test('sans forms.delete : 403 ; sans session : 401', async ({ client, assert }) => {
    const writer = await staff('write')
    const form = await FormFactory.with('owner').create()

    const forbidden = await client.delete(`${BASE}/${form.id}`).loginAs(writer)
    const anonymous = await client.delete(`${BASE}/${form.id}`)

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
    assert.isNotNull(await Form.find(form.id))
  })
})
