import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Response from '#models/response'
import { ERROR_MESSAGES } from '#exceptions/messages'
import { FormFactory } from '#database/factories/form_factory'
import { FORM_PASSWORD_ATTEMPTS } from '#services/form_password_guard'
import { asHuman } from '#tests/helpers/public_form'

const TOO_MANY = { errors: [{ message: ERROR_MESSAGES.tooManyRequests }] } as any

async function expectStatus(
  request: PromiseLike<{ assertStatus(status: number): void }>,
  status: number
) {
  const response = await request
  response.assertStatus(status)
}

/**
 * Le relais local (loopback) est de confiance : X-Forwarded-For donne l'adresse du visiteur,
 * comme pour le rendu serveur du site (E6-07).
 */
const fromIp = (ip: string) => ({ 'X-Forwarded-For': ip })

const SCHEMA = {
  fields: [{ id: 'nom', type: 'short_text' as const, label: 'Nom', required: false }],
}

const publishedForm = () =>
  FormFactory.with('owner').apply('published').merge({ schema: SCHEMA }).create()

test.group('limites du formulaire public (PRD S4, S14, S15)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('lecture : 60 par minute et par IP, puis 429 ; chaque visiteur relayé a son quota', async ({
    client,
    assert,
  }) => {
    const form = await publishedForm()
    const read = (ip: string) => client.get(`/api/v1/public/forms/${form.id}`).headers(fromIp(ip))

    for (let i = 0; i < 60; i++) await expectStatus(read('203.0.113.1'), 200)
    const blocked = await read('203.0.113.1')

    blocked.assertStatus(429)
    blocked.assertBody(TOO_MANY)
    assert.isAbove(Number(blocked.header('retry-after')), 0)
    await expectStatus(read('203.0.113.2'), 200)
  })

  test('lecture : le quota est par IP, tous formulaires confondus', async ({ client }) => {
    const [first, second] = await Promise.all([publishedForm(), publishedForm()])
    const read = (id: string) =>
      client.get(`/api/v1/public/forms/${id}`).headers(fromIp('203.0.113.3'))

    for (let i = 0; i < 60; i++) await expectStatus(read(i % 2 ? first.id : second.id), 200)

    await expectStatus(read(first.id), 429)
  })

  test('envoi : 20 par minute pour une IP et un formulaire, puis 429 sans insertion', async ({
    client,
    assert,
  }) => {
    const [form, other] = await Promise.all([publishedForm(), publishedForm()])
    const submit = (id: string, ip: string) =>
      client
        .post(`/api/v1/public/forms/${id}/responses`)
        .headers(fromIp(ip))
        .json({ ...asHuman(id), data: { nom: 'Ada' } })

    for (let i = 0; i < 20; i++) await expectStatus(submit(form.id, '198.51.100.1'), 201)
    const blocked = await submit(form.id, '198.51.100.1')

    blocked.assertStatus(429)
    blocked.assertBody(TOO_MANY)
    const saved = await Response.query().where('form_id', form.id)
    assert.lengthOf(saved, 20)
    // Autre formulaire ou autre visiteur : quota séparé.
    await expectStatus(submit(other.id, '198.51.100.1'), 201)
    await expectStatus(submit(form.id, '198.51.100.2'), 201)
  })

  test('mot de passe : 10 essais faux en 10 minutes, puis 429 même avec le bon', async ({
    client,
    assert,
  }) => {
    const form = await FormFactory.with('owner')
      .apply('published')
      .merge({ schema: SCHEMA })
      .with('secret', 1, (secret) => secret.merge({ accessPassword: 'ouvre-toi' }))
      .create()
    const submit = (password: string, ip = '192.0.2.1') =>
      client
        .post(`/api/v1/public/forms/${form.id}/responses`)
        .headers(fromIp(ip))
        .json({ ...asHuman(form.id), data: {}, password })

    for (let i = 0; i < FORM_PASSWORD_ATTEMPTS; i++) {
      const wrong = await submit(`essai-${i}`)
      wrong.assertStatus(403)
      wrong.assertBodyContains({ errors: [{ message: 'Mot de passe incorrect.' }] })
    }
    const blocked = await submit('ouvre-toi')

    blocked.assertStatus(429)
    assert.isAbove(Number(blocked.header('retry-after')), 0)
    const saved = await Response.query().where('form_id', form.id)
    assert.lengthOf(saved, 0)
    // Un autre visiteur n'est pas bloqué.
    await expectStatus(submit('ouvre-toi', '192.0.2.2'), 201)
  })

  test('mot de passe : un bon essai remet le compteur à zéro', async ({ client }) => {
    const form = await FormFactory.with('owner')
      .apply('published')
      .merge({ schema: SCHEMA })
      .with('secret', 1, (secret) => secret.merge({ accessPassword: 'ouvre-toi' }))
      .create()
    const submit = (password: string) =>
      client
        .post(`/api/v1/public/forms/${form.id}/responses`)
        .headers(fromIp('192.0.2.9'))
        .json({ ...asHuman(form.id), data: {}, password })

    for (let i = 0; i < FORM_PASSWORD_ATTEMPTS - 1; i++) await expectStatus(submit('faux'), 403)
    await expectStatus(submit('ouvre-toi'), 201)

    for (let i = 0; i < FORM_PASSWORD_ATTEMPTS - 1; i++) await expectStatus(submit('faux'), 403)
    await expectStatus(submit('ouvre-toi'), 201)
  })
})
