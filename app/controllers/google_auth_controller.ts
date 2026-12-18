import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import { frontendOrigin } from '#config/app'
import { googleConfigured } from '#config/ally'
import AuthenticationService from '#services/authentication_service'
import GoogleAccountService, { GoogleSignInRefused } from '#services/google_account_service'

/**
 * Codes d'échec transmis au frontend dans /auth?error=…
 */
export type GoogleSignInError =
  'access_denied' | 'google' | 'google_unavailable' | GoogleSignInRefused['reason']

/**
 * Redirige vers un chemin du site (même origine), jamais vers une URL fournie par la requête,
 * et sans recopier la query string du retour Google (code d'autorisation, état).
 */
function toSite(response: HttpContext['response'], path: string, error?: GoogleSignInError) {
  const url = new URL(path, frontendOrigin)
  if (error) url.searchParams.set('error', error)
  return response.redirect().withQs(false).toPath(url.toString())
}

/**
 * Connexion Google (PRD D13) : flux Ally avec état. Le retour ouvre la session puis redirige
 * vers le tableau de bord ; aucun jeton ni code n'est transmis au navigateur.
 */
export default class GoogleAuthController {
  async redirect({ ally, response }: HttpContext) {
    if (!googleConfigured) {
      return toSite(response, '/auth', 'google_unavailable')
    }
    return ally.use('google').redirect()
  }

  async callback({ ally, auth, session, response }: HttpContext) {
    const google = ally.use('google')

    if (google.accessDenied()) return toSite(response, '/auth', 'access_denied')
    if (google.stateMisMatch() || google.hasError()) {
      return toSite(response, '/auth', 'google')
    }

    try {
      const profile = await google.user()
      const user = await GoogleAccountService.resolve({
        id: profile.id,
        email: profile.email,
        name: profile.name || null,
        emailVerified: profile.emailVerificationState === 'verified',
      })
      await AuthenticationService.openSession({ auth, session }, user)
    } catch (error) {
      if (error instanceof GoogleSignInRefused) {
        return toSite(response, '/auth', error.reason)
      }
      logger.error({ err: error }, 'retour Google en échec')
      return toSite(response, '/auth', 'google')
    }

    return toSite(response, '/dashboard')
  }
}
