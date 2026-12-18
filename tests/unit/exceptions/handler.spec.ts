import { test } from '@japa/runner'
import { errors as lucidErrors } from '@adonisjs/lucid'
import testUtils from '@adonisjs/core/services/test_utils'
import HttpExceptionHandler from '#exceptions/handler'
import { errors as bouncerErrors, AuthorizationResponse } from '@adonisjs/bouncer'
import BusinessException from '#exceptions/business_exception'
import { ERROR_MESSAGES } from '#exceptions/messages'

async function render(error: unknown) {
  const ctx = await testUtils.createHttpContext()
  await new HttpExceptionHandler().handle(error, ctx)
  return { status: ctx.response.getStatus(), body: ctx.response.getBody() }
}

test.group('HttpExceptionHandler.handle', () => {
  test('chemin de fichier refusé par Drive : 404, pas une panne', async ({ assert }) => {
    // Erreur de flydrive (sous @adonisjs/drive), reconnue par son code.
    const error = Object.assign(new Error('Path traversal segment detected in key "../.env"'), {
      code: 'E_PATH_TRAVERSAL_DETECTED',
    })

    assert.deepEqual(await render(error), {
      status: 404,
      body: { errors: [{ message: ERROR_MESSAGES.notFound }] },
    })
  })

  test('fichier absent sous /uploads : 404 ; autre échec de lecture : 500 générique', async ({
    assert,
  }) => {
    const servingError = (cause: object) =>
      Object.assign(new Error('Cannot serve local file using drive', { cause }), {
        code: 'E_CANNOT_SERVE_FILE',
        status: 500,
      })

    const missing = servingError(
      Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' })
    )
    const broken = servingError(
      Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
    )

    assert.deepEqual(await render(missing), {
      status: 404,
      body: { errors: [{ message: ERROR_MESSAGES.notFound }] },
    })
    assert.deepEqual(await render(broken), {
      status: 500,
      body: { errors: [{ message: ERROR_MESSAGES.generic }] },
    })
  })

  test('refus Bouncer : garde le statut de la policy, message français', async ({ assert }) => {
    const notFound = new bouncerErrors.E_AUTHORIZATION_FAILURE(
      AuthorizationResponse.deny('Not found', 404)
    )
    const forbidden = new bouncerErrors.E_AUTHORIZATION_FAILURE(AuthorizationResponse.deny())

    assert.deepEqual(await render(notFound), {
      status: 404,
      body: { errors: [{ message: ERROR_MESSAGES.notFound }] },
    })
    assert.deepEqual(await render(forbidden), {
      status: 403,
      body: { errors: [{ message: ERROR_MESSAGES.forbidden }] },
    })
  })

  test('masque une erreur SQL derrière le message générique', async ({ assert }) => {
    const error = Object.assign(new Error('insert into "users" - duplicate key value violates'), {
      code: '23505',
      detail: 'Key (email)=(a@b.c) already exists.',
    })

    const { status, body } = await render(error)

    assert.equal(status, 500)
    assert.deepEqual(body, { errors: [{ message: ERROR_MESSAGES.generic }] })
  })

  test("n'expose jamais le message d'une erreur inattendue", async ({ assert }) => {
    const { status, body } = await render(new TypeError('Cannot read properties of undefined'))

    assert.equal(status, 500)
    assert.notInclude(JSON.stringify(body), 'Cannot read')
  })

  test('renvoie tel quel le message d’une erreur métier', async ({ assert }) => {
    const { status, body } = await render(
      new BusinessException('Le nombre maximum de réponses a été atteint.', 409)
    )

    assert.equal(status, 409)
    assert.deepEqual(body, {
      errors: [{ message: 'Le nombre maximum de réponses a été atteint.' }],
    })
  })

  test('traduit une ligne introuvable en 404 français', async ({ assert }) => {
    const { status, body } = await render(new lucidErrors.E_ROW_NOT_FOUND())

    assert.equal(status, 404)
    assert.deepEqual(body, { errors: [{ message: ERROR_MESSAGES.notFound }] })
  })

  test("remplace le message d'une erreur 4xx d'un paquet par un message français", async ({
    assert,
  }) => {
    const error = Object.assign(new Error('request entity too large'), { status: 413 })

    const { status, body } = await render(error)

    assert.equal(status, 413)
    assert.deepEqual(body, { errors: [{ message: ERROR_MESSAGES.payloadTooLarge }] })
  })

  test('un statut 4xx sans message connu reçoit « Requête invalide. »', async ({ assert }) => {
    const { status, body } = await render(Object.assign(new Error('teapot'), { status: 418 }))

    assert.equal(status, 418)
    assert.deepEqual(body, { errors: [{ message: ERROR_MESSAGES.badRequest }] })
  })

  test('une valeur lancée qui n’est pas une erreur devient une 500 générique', async ({
    assert,
  }) => {
    const { status, body } = await render('boom')

    assert.equal(status, 500)
    assert.deepEqual(body, { errors: [{ message: ERROR_MESSAGES.generic }] })
  })
})

test.group('HttpExceptionHandler.report', () => {
  test("journalise le détail d'une panne avec l'identifiant de requête", async ({ assert }) => {
    const ctx = await testUtils.createHttpContext()
    const logged: unknown[][] = []
    ctx.logger = { log: (...args: unknown[]) => logged.push(args) } as any

    const error = new Error('connection terminated unexpectedly')
    await new HttpExceptionHandler().report(error, ctx)

    assert.lengthOf(logged, 1)
    const [level, payload, message] = logged[0] as [string, Record<string, unknown>, string]
    assert.equal(level, 'error')
    assert.strictEqual(payload.err, error)
    assert.property(payload, 'x-request-id')
    assert.equal(message, 'connection terminated unexpectedly')
  })
})
