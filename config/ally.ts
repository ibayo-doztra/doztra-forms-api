import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { defineConfig, services } from '@adonisjs/ally'
import { frontendOrigin } from '#config/app'

const clientId = env.get('GOOGLE_CLIENT_ID')
const clientSecret = env.get('GOOGLE_CLIENT_SECRET')

/**
 * Sans identifiants, la connexion Google est indisponible (dev, CI du frontend) ; en production,
 * on refuse de démarrer plutôt que d'afficher un bouton qui échoue.
 */
export const googleConfigured = Boolean(clientId && clientSecret)

if (app.inProduction && !googleConfigured) {
  throw new Error(
    'Connexion Google non configurée en production : GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET'
  )
}

/**
 * Le retour de Google passe par le relais du site (même origine, PRD D14) : c'est cette URL
 * qui est déclarée dans Google Cloud.
 */
export const googleCallbackUrl = new URL('/api/v1/auth/google/callback', frontendOrigin).toString()

const allyConfig = defineConfig({
  google: services.google({
    clientId: clientId ?? '',
    clientSecret: clientSecret?.release() ?? '',
    callbackUrl: googleCallbackUrl,
    scopes: ['openid', 'email', 'profile'],
    prompt: 'select_account',
  }),
})

export default allyConfig

declare module '@adonisjs/ally/types' {
  interface SocialProviders extends InferSocialProviders<typeof allyConfig> {}
}
