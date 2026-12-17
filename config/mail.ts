import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { defineConfig, transports } from '@adonisjs/mail'

/**
 * En production, l'envoi réel est obligatoire : on refuse de démarrer sans SMTP complet plutôt
 * que de perdre silencieusement les emails de confirmation.
 */
const REQUIRED_IN_PRODUCTION = [
  'MAIL_FROM_ADDRESS',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USERNAME',
  'SMTP_PASSWORD',
] as const

if (app.inProduction) {
  const missing = REQUIRED_IN_PRODUCTION.filter((name) => env.get(name) === undefined)
  if (missing.length > 0) {
    throw new Error(`Configuration email incomplète en production : ${missing.join(', ')}`)
  }
}

const username = env.get('SMTP_USERNAME')
const password = env.get('SMTP_PASSWORD')

const mailConfig = defineConfig({
  default: 'smtp',

  from: {
    address: env.get('MAIL_FROM_ADDRESS', 'no-reply@example.com'),
    name: env.get('MAIL_FROM_NAME', 'Doztra Forms'),
  },

  mailers: {
    smtp: transports.smtp({
      // Par défaut : Mailpit local (docker-compose.yml), qui capture tout sans rien envoyer.
      host: env.get('SMTP_HOST', '127.0.0.1'),
      port: env.get('SMTP_PORT', 1025),
      secure: env.get('SMTP_SECURE', false),
      auth:
        username && password
          ? { type: 'login', user: username, pass: password.release() }
          : undefined,
    }),
  },
})

export default mailConfig

declare module '@adonisjs/mail/types' {
  export interface MailersList extends InferMailers<typeof mailConfig> {}
}
