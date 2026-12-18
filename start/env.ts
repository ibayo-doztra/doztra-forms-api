/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string({ format: 'url', tld: false }),
  /**
   * Environnement fonctionnel (journal d'audit, contexte backoffice), distinct de NODE_ENV :
   * un staging tourne avec NODE_ENV=production et APP_ENV=staging.
   */
  APP_ENV: Env.schema.enum(['dev', 'staging', 'prod'] as const),
  /**
   * Origine du site (frontend) : seule origine autorisée à écrire (contrôle de l'en-tête
   * Origin, E0-06) et base des liens envoyés par email.
   */
  FRONTEND_URL: Env.schema.string({ format: 'url', tld: false }),
  /**
   * Relais de confiance pour X-Forwarded-For, séparés par des virgules : adresses, plages CIDR
   * ou mots-clés proxy-addr (loopback, linklocal, uniquelocal). Défaut : loopback.
   */
  TRUSTED_PROXIES: Env.schema.string.optional(),

  // Session
  SESSION_DRIVER: Env.schema.enum(['database', 'memory'] as const),

  // Database (PostgreSQL)
  DB_HOST: Env.schema.string({ format: 'host' }),
  DB_PORT: Env.schema.number(),
  DB_USER: Env.schema.string(),
  DB_PASSWORD: Env.schema.secret(),
  DB_DATABASE: Env.schema.string(),

  /**
   * Emails (E2-01). Facultatives hors production (Mailpit local par défaut) ; exigées en
   * production par config/mail.ts.
   */
  MAIL_FROM_NAME: Env.schema.string.optional(),
  MAIL_FROM_ADDRESS: Env.schema.string.optional({ format: 'email' }),
  SMTP_HOST: Env.schema.string.optional({ format: 'host' }),
  SMTP_PORT: Env.schema.number.optional(),
  SMTP_SECURE: Env.schema.boolean.optional(),
  SMTP_USERNAME: Env.schema.string.optional(),
  SMTP_PASSWORD: Env.schema.secret.optional(),

  /**
   * Connexion Google (E2-04). Facultatives hors production (le bouton Google renvoie alors sur
   * /auth?error=google_unavailable) ; exigées en production par config/ally.ts.
   */
  GOOGLE_CLIENT_ID: Env.schema.string.optional(),
  GOOGLE_CLIENT_SECRET: Env.schema.secret.optional(),

  /**
   * Limites de débit (E2-05) : compteurs en base (table rate_limits) par défaut ; `memory`
   * pour les tests.
   */
  LIMITER_STORE: Env.schema.enum.optional(['database', 'memory'] as const),

  /**
   * Fichiers des formulaires (E3-06) : disque local. DRIVE_LOCATION = dossier absolu (volume
   * sauvegardé en production) ; par défaut `storage/` à la racine de l'application.
   */
  DRIVE_DISK: Env.schema.enum.optional(['fs'] as const),
  DRIVE_LOCATION: Env.schema.string.optional(),
})
