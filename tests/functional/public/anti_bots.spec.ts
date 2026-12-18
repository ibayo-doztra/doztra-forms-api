import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Response from '#models/response'
import { FormFactory } from '#database/factories/form_factory'
import SubmissionGuard, { MIN_FILL_DELAY_MS } from '#services/submission_guard'
import { asHuman } from '#tests/helpers/public_form'

const SCHEMA = {
  fields: [{ id: 'nom', type: 'short_text' as const, label: 'Nom', required: true }],
}
const RECEIPT = { data: { confirmationMessage: 'Merci pour votre réponse !', redirectUrl: null } }

const publishedForm = () =>
  FormFactory.with('owner').apply('published').merge({ schema: SCHEMA }).create()

const url = (id: string) => `/api/v1/public/forms/${id}/responses`

async function savedFor(formId: string) {
  const responses = await Response.query().where('form_id', formId)
  return responses.length
}

/**
 * PRD D19 : un robot reçoit la même réussite qu'un humain, mais rien n'est enregistré.
 */
test.group('anti-robots de l’envoi (E4-05)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('humain : réponse enregistrée', async ({ client, assert }) => {
    const form = await publishedForm()

    const response = await client
      .post(url(form.id))
      .json({ ...asHuman(form.id), website: '', data: { nom: 'Ada' } })

    response.assertStatus(201)
    response.assertBody(RECEIPT)
    assert.equal(await savedFor(form.id), 1)
  })

  test('fausse réussite, rien d’enregistré : {$self}')
    .with([
      'champ leurre rempli',
      'champ leurre non textuel',
      'jeton absent',
      'jeton trop récent',
      'jeton d’un autre formulaire',
      'jeton modifié',
      'jeton non textuel',
    ])
    .run(async ({ client, assert }, scenario) => {
      const [form, other] = await Promise.all([publishedForm(), publishedForm()])
      const human = asHuman(form.id).submissionToken
      const bodies: Record<string, Record<string, unknown>> = {
        'champ leurre rempli': { submissionToken: human, website: 'https://spam.example' },
        'champ leurre non textuel': { submissionToken: human, website: 42 },
        'jeton absent': {},
        'jeton trop récent': { submissionToken: SubmissionGuard.issueToken(form.id) },
        'jeton d’un autre formulaire': { submissionToken: asHuman(other.id).submissionToken },
        'jeton modifié': { submissionToken: `${human.slice(0, -4)}AAAA` },
        'jeton non textuel': { submissionToken: { issuedAt: 0 } },
      }

      const response = await client
        .post(url(form.id))
        .json({ ...bodies[scenario], data: { nom: 'Robot' } })

      response.assertStatus(201)
      response.assertBody(RECEIPT)
      assert.equal(await savedFor(form.id), 0)
    })

  test('un robot n’apprend rien des autres contrôles (données invalides, formulaire fermé)', async ({
    client,
    assert,
  }) => {
    const form = await FormFactory.with('owner')
      .apply('published')
      .merge({
        schema: {
          ...SCHEMA,
          settings: {
            access: { visibility: 'public', closeAt: '2020-01-01T00:00:00.000Z', captcha: false },
            submission: { confirmationMessage: 'Merci !', allowMultiple: true },
            notifications: { emailOnSubmit: false },
          },
        },
      })
      .create()

    const response = await client.post(url(form.id)).json({ website: 'x', data: { nom: '' } })

    response.assertStatus(201)
    response.assertBody({ data: { confirmationMessage: 'Merci !', redirectUrl: null } })
    assert.equal(await savedFor(form.id), 0)
  })

  test('formulaire non publié : 404 même pour un robot', async ({ client }) => {
    const draft = await FormFactory.with('owner').merge({ schema: SCHEMA }).create()

    const response = await client.post(url(draft.id)).json({ website: 'x', data: {} })

    response.assertStatus(404)
  })

  test('jeton ancien (page restée ouverte une semaine) : accepté', async ({ client, assert }) => {
    const form = await publishedForm()
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000

    const response = await client
      .post(url(form.id))
      .json({ submissionToken: SubmissionGuard.issueToken(form.id, weekAgo), data: { nom: 'Ada' } })

    response.assertStatus(201)
    assert.equal(await savedFor(form.id), 1)
  })

  test('parcours réel : jeton lu à l’ouverture, envoi après le délai minimal', async ({
    client,
    assert,
    cleanup,
  }) => {
    const form = await publishedForm()
    const opened = await client.get(`/api/v1/public/forms/${form.id}`)
    const { submissionToken } = (opened.body() as { data: { submissionToken: string } }).data

    const tooFast = await client.post(url(form.id)).json({ submissionToken, data: { nom: 'Ada' } })
    tooFast.assertStatus(201)
    assert.equal(await savedFor(form.id), 0)

    const realNow = Date.now
    cleanup(() => {
      Date.now = realNow
    })
    Date.now = () => realNow() + MIN_FILL_DELAY_MS + 100

    const human = await client.post(url(form.id)).json({ submissionToken, data: { nom: 'Ada' } })

    human.assertStatus(201)
    assert.equal(await savedFor(form.id), 1)
  })
})
