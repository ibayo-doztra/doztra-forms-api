import { test } from '@japa/runner'
import { Logger } from '@adonisjs/core/logger'
import { redact } from '#config/logger'

/**
 * Journal de test : capture les lignes JSON écrites par pino avec la configuration réelle.
 */
function captureLogger() {
  const lines: string[] = []
  const logger = new Logger({
    enabled: true,
    level: 'info',
    redact,
    destination: { write: (line: string) => lines.push(line) },
  })
  return { logger, output: () => lines.join('') }
}

test.group('config.logger (redact)', () => {
  test('masque mots de passe, cookies et jetons', ({ assert }) => {
    const { logger, output } = captureLogger()

    logger.info(
      {
        password: 'secret-1',
        body: {
          password: 'secret-2',
          passwordConfirmation: 'secret-3',
          accessPassword: 'secret-4',
        },
        headers: { cookie: 'doztra-session=secret-5', authorization: 'Bearer secret-6' },
        token: 'secret-7',
      },
      'test'
    )

    const written = output()
    for (let i = 1; i <= 7; i++) assert.notInclude(written, `secret-${i}`)
    assert.include(written, '[masqué]')
  })

  test('masque le contenu des réponses des visiteurs', ({ assert }) => {
    const { logger, output } = captureLogger()

    logger.info({ response: { data: { nom: 'donnée-privée' } } }, 'test')

    assert.notInclude(output(), 'donnée-privée')
  })

  test('garde le reste du message', ({ assert }) => {
    const { logger, output } = captureLogger()

    logger.info({ formId: 'abc', email: 'awa@example.com' }, 'connexion refusée')

    assert.include(output(), 'connexion refusée')
    assert.include(output(), 'abc')
  })
})
