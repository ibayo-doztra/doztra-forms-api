import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import AuditLog from '#models/audit_log'
import Response from '#models/response'
import { type PermissionKey } from '#models/backoffice_permission'
import AuditService from '#services/audit_service'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import { grantBackoffice } from '#tests/helpers/backoffice'

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

function staff(...keys: PermissionKey[]) {
  return UserFactory.create().then((user) =>
    grantBackoffice(user, 'backoffice', Object.fromEntries(keys.map((key) => [key, true])))
  )
}

function rowsOf<T = Record<string, any>>(response: { body(): unknown }) {
  return (response.body() as { data: T[] }).data
}

async function responseAt(formId: string, daysAgo: number) {
  return Response.create({
    formId,
    data: { nom: 'Ada' },
    submittedAt: DateTime.now().minus({ days: daysAgo }),
  })
}

test.group('backoffice.responses.index', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('réponses de tous les formulaires, avec le titre, les plus récentes d’abord', async ({
    client,
    assert,
  }) => {
    const reader = await staff('responsesRead')
    const first = await FormFactory.merge({ title: 'Sondage' }).with('owner').create()
    const second = await FormFactory.merge({ title: 'Inscription' }).with('owner').create()
    const old = await responseAt(first.id, 3)
    const recent = await responseAt(second.id, 1)

    const response = await client.get('/api/v1/backoffice/responses').loginAs(reader)

    response.assertStatus(200)
    const rows = rowsOf(response)
    assert.deepEqual(
      rows.map(({ id }) => id),
      [recent.id, old.id]
    )
    assert.deepEqual(Object.keys(rows[0]).sort(), [
      'data',
      'formId',
      'formTitle',
      'id',
      'submittedAt',
    ])
    assert.equal(rows[0].formTitle, 'Inscription')
    assert.deepEqual(rows[0].data, { nom: 'Ada' })
  })

  test('filtre par formulaire, paginé', async ({ client, assert }) => {
    const reader = await staff('responsesRead')
    const form = await FormFactory.with('owner').with('responses', 3).create()
    await FormFactory.with('owner').with('responses', 2).create()

    const response = await client
      .get('/api/v1/backoffice/responses')
      .qs({ formId: form.id, perPage: 2 })
      .loginAs(reader)

    response.assertStatus(200)
    assert.lengthOf(rowsOf(response), 2)
    assert.isTrue(rowsOf(response).every(({ formId }) => formId === form.id))
    assert.equal((response.body() as { metadata: { total: number } }).metadata.total, 3)
  })

  test('formId invalide : 422', async ({ client }) => {
    const reader = await staff('responsesRead')

    const response = await client
      .get('/api/v1/backoffice/responses')
      .qs({ formId: "1' or '1'='1" })
      .loginAs(reader)

    response.assertStatus(422)
  })

  test('sans responses.read : 403 ; sans session : 401', async ({ client }) => {
    const other = await staff('responsesDelete', 'formsRead')

    const forbidden = await client.get('/api/v1/backoffice/responses').loginAs(other)
    const anonymous = await client.get('/api/v1/backoffice/responses')

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
  })
})

test.group('backoffice.responses.destroy', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('supprime la réponse ; audit sans les données du visiteur', async ({ client, assert }) => {
    const deleter = await staff('responsesDelete')
    const form = await FormFactory.with('owner').create()
    const kept = await responseAt(form.id, 1)
    const target = await responseAt(form.id, 2)

    const response = await client
      .delete(`/api/v1/backoffice/responses/${target.id}`)
      .loginAs(deleter)

    response.assertStatus(204)
    assert.isNull(await Response.find(target.id))
    assert.isNotNull(await Response.find(kept.id))
    const [log] = await AuditLog.query().where('action', 'responses.delete')
    assert.equal(log.actorId, deleter.id)
    assert.equal(log.targetType, 'response')
    assert.equal(log.targetId, target.id)
    assert.deepEqual(Object.keys(log.metadata).sort(), ['formId', 'submittedAt'])
    assert.equal(log.metadata.formId, form.id)
  })

  test('inconnue ou id mal formé : 404, sans audit', async ({ client, assert }) => {
    const deleter = await staff('responsesDelete')

    for (const id of [UNKNOWN_ID, 'pas-un-uuid']) {
      const response = await client.delete(`/api/v1/backoffice/responses/${id}`).loginAs(deleter)
      response.assertStatus(404)
    }
    assert.lengthOf(await AuditLog.all(), 0)
  })

  test('sans responses.delete : 403 ; sans session : 401', async ({ client, assert }) => {
    const reader = await staff('responsesRead', 'responsesWrite')
    const form = await FormFactory.with('owner').create()
    const target = await responseAt(form.id, 1)

    const forbidden = await client
      .delete(`/api/v1/backoffice/responses/${target.id}`)
      .loginAs(reader)
    const anonymous = await client.delete(`/api/v1/backoffice/responses/${target.id}`)

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
    assert.isNotNull(await Response.find(target.id))
  })
})

test.group('backoffice.audit_logs.index', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  async function log(action: 'forms.delete' | 'users.delete', minutesAgo: number) {
    const entry = await db.transaction((trx) =>
      AuditService.log({ actor: null, action, targetType: 'form', targetId: UNKNOWN_ID }, trx)
    )
    await db
      .from('audit_logs')
      .where('id', entry.id)
      .update({ created_at: DateTime.now().minus({ minutes: minutesAgo }).toJSDate() })
    return entry
  }

  test('les plus récentes d’abord, toutes les colonnes', async ({ client, assert }) => {
    const reader = await staff('auditRead')
    const older = await log('forms.delete', 10)
    const newer = await log('users.delete', 1)

    const response = await client.get('/api/v1/backoffice/audit-logs').loginAs(reader)

    response.assertStatus(200)
    const rows = rowsOf(response)
    assert.deepEqual(
      rows.map(({ id }) => id),
      [newer.id, older.id]
    )
    assert.deepEqual(Object.keys(rows[0]).sort(), [
      'action',
      'actorEmail',
      'actorId',
      'createdAt',
      'env',
      'id',
      'metadata',
      'targetId',
      'targetType',
    ])
  })

  test('filtre par action et limite', async ({ client, assert }) => {
    const reader = await staff('auditRead')
    await log('forms.delete', 3)
    await log('forms.delete', 2)
    await log('users.delete', 1)

    const filtered = await client
      .get('/api/v1/backoffice/audit-logs')
      .qs({ action: 'forms.delete' })
      .loginAs(reader)
    const limited = await client
      .get('/api/v1/backoffice/audit-logs')
      .qs({ limit: 1 })
      .loginAs(reader)

    assert.lengthOf(rowsOf(filtered), 2)
    assert.isTrue(rowsOf(filtered).every(({ action }) => action === 'forms.delete'))
    assert.lengthOf(rowsOf(limited), 1)
  })

  test('limite au-delà de 500 ou action inconnue : 422', async ({ client }) => {
    const reader = await staff('auditRead')

    for (const qs of [{ limit: 501 }, { limit: 0 }, { action: 'forms.export' }]) {
      const response = await client
        .get('/api/v1/backoffice/audit-logs')
        .qs(qs as any)
        .loginAs(reader)
      response.assertStatus(422)
    }
  })

  test('sans audit.read : 403 ; sans session : 401', async ({ client }) => {
    const other = await staff('auditWrite', 'auditDelete')

    const forbidden = await client.get('/api/v1/backoffice/audit-logs').loginAs(other)
    const anonymous = await client.get('/api/v1/backoffice/audit-logs')

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
  })
})

test.group('backoffice.stats', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('comptes, formulaires par statut, réponses totales, sur 7 et 30 jours', async ({
    client,
  }) => {
    const reader = await staff('statsRead')
    const published = await FormFactory.with('owner').apply('published').create()
    await FormFactory.with('owner').create()
    await FormFactory.with('owner').create()
    for (const days of [1, 6, 10, 29, 45]) await responseAt(published.id, days)

    const response = await client.get('/api/v1/backoffice/stats').loginAs(reader)

    response.assertStatus(200)
    response.assertBody({
      data: {
        usersCount: 4,
        formsCount: 3,
        publishedCount: 1,
        draftCount: 2,
        responsesTotal: 5,
        responses7d: 2,
        responses30d: 4,
      },
    })
  })

  test('plateforme vide : des zéros', async ({ client, assert }) => {
    const reader = await staff('statsRead')

    const response = await client.get('/api/v1/backoffice/stats').loginAs(reader)

    const { data } = response.body() as { data: Record<string, number> }
    assert.deepEqual(data, {
      usersCount: 1,
      formsCount: 0,
      publishedCount: 0,
      draftCount: 0,
      responsesTotal: 0,
      responses7d: 0,
      responses30d: 0,
    })
  })

  test('sans stats.read : 403 ; sans session : 401', async ({ client }) => {
    const other = await staff('statsWrite', 'usersRead')

    const forbidden = await client.get('/api/v1/backoffice/stats').loginAs(other)
    const anonymous = await client.get('/api/v1/backoffice/stats')

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
  })
})
