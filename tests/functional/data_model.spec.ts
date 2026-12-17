import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'

/**
 * Modèle de données du PRD §6 : valeurs par défaut, contraintes et cascades, vérifiées
 * directement sur PostgreSQL (les modèles Lucid arrivent avec E1-02).
 */
const SECTIONS = ['users', 'forms', 'responses', 'audit', 'stats']
const LEVELS = ['read', 'write', 'delete']

function createUser(email = 'awa@example.com') {
  return User.create({ email, password: 'motdepasse-solide' })
}

async function createForm(ownerId: string, values: Record<string, unknown> = {}) {
  const [form] = await db
    .table('forms')
    .insert({ owner_id: ownerId, created_at: new Date(), updated_at: new Date(), ...values })
    .returning('*')
  return form
}

async function count(table: string): Promise<number> {
  const [row] = await db.from(table).count('* as total')
  return Number(row.total)
}

test.group('modèle de données (PRD §6)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('un formulaire neuf est un brouillon vide', async ({ assert }) => {
    const user = await createUser()

    const form = await createForm(user.id)

    assert.match(form.id, /^[0-9a-f-]{36}$/)
    assert.equal(form.title, 'Nouveau formulaire')
    assert.equal(form.description, '')
    assert.equal(form.status, 'draft')
    assert.deepEqual(form.schema, { fields: [] })
  })

  test('le statut d’un formulaire est limité à draft et published', async ({ assert }) => {
    const user = await createUser()

    await assert.rejects(() => createForm(user.id, { status: 'archived' }))
  })

  test('une réponse est horodatée par la base', async ({ assert }) => {
    const user = await createUser()
    const form = await createForm(user.id)

    const [response] = await db
      .table('responses')
      .insert({ form_id: form.id, data: { nom: 'Awa' } })
      .returning('*')

    assert.instanceOf(response.submitted_at, Date)
    assert.deepEqual(response.data, { nom: 'Awa' })
  })

  test('supprimer un compte supprime tout ce qui lui appartient', async ({ assert }) => {
    const user = await createUser()
    const form = await createForm(user.id)
    await db.table('form_secrets').insert({
      form_id: form.id,
      access_password: 'secret',
      updated_at: new Date(),
    })
    await db.table('responses').insert({ form_id: form.id, data: {} })
    await db.table('user_roles').insert({ user_id: user.id, role: 'backoffice' })
    await db.table('backoffice_permissions').insert({ user_id: user.id, updated_at: new Date() })
    await db.table('email_verification_tokens').insert({
      user_id: user.id,
      hash: 'haché',
      expires_at: new Date(Date.now() + 86_400_000),
    })

    await user.delete()

    for (const table of [
      'forms',
      'form_secrets',
      'responses',
      'user_roles',
      'backoffice_permissions',
      'email_verification_tokens',
    ]) {
      assert.equal(await count(table), 0, table)
    }
  })

  test('le journal d’audit survit à la suppression de son acteur', async ({ assert }) => {
    const admin = await createUser('admin@example.com')
    const member = await createUser()
    await db
      .table('user_roles')
      .insert({ user_id: member.id, role: 'backoffice', granted_by: admin.id })
    await db.table('audit_logs').insert({
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'users.role.grant',
      target_type: 'user',
      target_id: member.id,
      env: 'dev',
    })

    await admin.delete()

    const [log] = await db.from('audit_logs')
    assert.isNull(log.actor_id)
    assert.equal(log.actor_email, 'admin@example.com')
    assert.deepEqual(log.metadata, {})
    const [role] = await db.from('user_roles').where('user_id', member.id)
    assert.isNull(role.granted_by)
  })

  test('un rôle n’est accordé qu’une fois et reste dans la liste fermée', async ({ assert }) => {
    const user = await createUser()
    await db.table('user_roles').insert({ user_id: user.id, role: 'superadmin' })

    await assert.rejects(() =>
      db.table('user_roles').insert({ user_id: user.id, role: 'superadmin' })
    )
    await assert.rejects(() => db.table('user_roles').insert({ user_id: user.id, role: 'root' }))
  })

  test('les 15 permissions du backoffice sont refusées par défaut', async ({ assert }) => {
    const user = await createUser()

    const [permissions] = await db
      .table('backoffice_permissions')
      .insert({ user_id: user.id, updated_at: new Date() })
      .returning('*')

    for (const section of SECTIONS) {
      for (const level of LEVELS) {
        assert.isFalse(permissions[`${section}_${level}`], `${section}_${level}`)
      }
    }
    const booleans = Object.values(permissions).filter((value) => typeof value === 'boolean')
    assert.lengthOf(booleans, 15)
  })

  test('les index des listes et du journal existent', async ({ assert }) => {
    const rows = await db
      .from('pg_indexes')
      .where('schemaname', 'public')
      .select('indexname', 'indexdef')
    const definitions = new Map(rows.map((row) => [row.indexname, row.indexdef]))

    assert.include(definitions.get('forms_owner_id_updated_at_index'), 'updated_at DESC')
    assert.include(definitions.get('responses_form_id_submitted_at_index'), 'submitted_at DESC')
    assert.include(definitions.get('audit_logs_created_at_index'), 'created_at DESC')
    assert.isTrue(definitions.has('audit_logs_action_index'))
    assert.isTrue(definitions.has('user_roles_user_id_role_unique'))
  })
})
