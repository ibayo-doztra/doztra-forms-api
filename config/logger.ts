import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { defineConfig, syncDestination, targets } from '@adonisjs/core/logger'

/**
 * Données jamais écrites dans le journal : mots de passe, cookies, jetons, contenu des
 * réponses des visiteurs. Les chemins sont ceux des objets passés au logger.
 */
export const redact = {
  censor: '[masqué]',
  paths: [
    'password',
    'passwordConfirmation',
    'accessPassword',
    'token',
    'cookie',
    '*.password',
    '*.passwordConfirmation',
    '*.accessPassword',
    '*.token',
    '*.cookie',
    'headers.cookie',
    'headers.authorization',
    'headers["set-cookie"]',
    'req.headers.cookie',
    'req.headers.authorization',
    'res.headers["set-cookie"]',
    'request.headers.cookie',
    'request.headers.authorization',
    'response.data',
    'responses',
  ],
}

const loggerConfig = defineConfig({
  /**
   * Default logger name used by ctx.logger and app logger calls.
   */
  default: 'app',

  loggers: {
    app: {
      /**
       * Toggle this logger on/off.
       */
      enabled: true,

      /**
       * Logger name shown in log records.
       */
      name: env.get('APP_NAME'),

      /**
       * Minimum level to output (trace, debug, info, warn, error, fatal).
       */
      level: env.get('LOG_LEVEL'),
      redact,

      /**
       * Use sync destination in non-production for immediate flush.
       */
      destination: !app.inProduction ? await syncDestination() : undefined,

      /**
       * Configure where logs are written.
       */
      transport: {
        targets: [targets.file({ destination: 1 })],
      },
    },
  },
})

export default loggerConfig

/**
 * Inferring types for the list of loggers you have configured
 * in your application.
 */
declare module '@adonisjs/core/types' {
  export interface LoggersList extends InferLoggers<typeof loggerConfig> {}
}
