/*
|--------------------------------------------------------------------------
| Limites de débit (PRD S4)
|--------------------------------------------------------------------------
|
| Une limite par route publique sensible. L'adresse est celle du visiteur, lue derrière le
| relais de confiance (config/app.ts, trustProxy) ; au-delà, 429 avec le message français de
| app/exceptions/messages.ts et l'en-tête Retry-After.
|
*/

import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'

/**
 * Email saisi, normalisé comme en base (citext) : changer la casse ne donne pas de nouveaux
 * essais. Une valeur absente ou d'un autre type compte pour un email vide.
 */
function emailOf(ctx: HttpContext): string {
  const email = ctx.request.input('email')
  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : ''
}

/**
 * Connexion : 5 essais par minute pour un couple adresse IP + email, puis 5 minutes d'attente.
 */
export const loginThrottle = limiter.define('login', (ctx) =>
  limiter
    .allowRequests(5)
    .every('1 minute')
    .usingKey(`login_${ctx.request.ip()}_${emailOf(ctx)}`)
    .blockFor('5 mins')
)

/**
 * Inscription : 5 comptes par heure et par adresse IP.
 */
export const signupThrottle = limiter.define('signup', (ctx) =>
  limiter.allowRequests(5).every('1 hour').usingKey(`signup_${ctx.request.ip()}`)
)

/**
 * Renvoi du lien de confirmation : 3 par heure et par email, quelle que soit l'adresse IP,
 * pour qu'on ne puisse pas inonder une boîte mail.
 */
export const resendVerificationThrottle = limiter.define('resend_verification', (ctx) =>
  limiter
    .allowRequests(3)
    .every('1 hour')
    .usingKey(`resend_${emailOf(ctx)}`)
)
