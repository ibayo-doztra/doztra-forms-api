import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { defineConfig, stores } from '@adonisjs/session'

/**
 * Session par cookie (PRD D2, S2) : seul moyen d'authentification de l'API. Le cookie ne porte
 * que l'identifiant de session (signé) ; les données restent côté serveur (magasin `database`
 * en dev et en production, `memory` en test).
 */
const sessionConfig = defineConfig({
  enabled: true,

  cookieName: 'doztra-session',

  /**
   * Le cookie survit à la fermeture du navigateur : session de 30 jours.
   */
  clearWithBrowser: false,

  age: '30 days',

  cookie: {
    path: '/',
    httpOnly: true,
    secure: app.inProduction,
    sameSite: 'lax',
  },

  store: env.get('SESSION_DRIVER'),

  stores: {
    database: stores.database(),
  },
})

export default sessionConfig
