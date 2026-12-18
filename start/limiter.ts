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

/**
 * Lecture d'un formulaire public : 60 par minute et par adresse IP (PRD S14). Le rendu serveur
 * du site transmet l'IP du visiteur (X-Forwarded-For, cru seulement depuis le relais de
 * confiance) : chaque visiteur a son propre quota, sans exemption pour le site.
 */
export const publicReadThrottle = limiter.define('public_read', (ctx) =>
  limiter.allowRequests(60).every('1 minute').usingKey(`public_read_${ctx.request.ip()}`)
)

/**
 * Envoi d'une réponse : 20 par minute pour un couple adresse IP + formulaire (PRD S4).
 */
export const responseSubmitThrottle = limiter.define('response_submit', (ctx) =>
  limiter
    .allowRequests(20)
    .every('1 minute')
    .usingKey(`response_submit_${ctx.request.ip()}_${ctx.params.id}`)
)

export const BACKOFFICE_REQUESTS_PER_MINUTE = 300

/**
 * Backoffice : 300 requêtes par minute **par compte** (PRD S4), toutes routes confondues, contre
 * l'aspiration en masse par un compte compromis. Placé après `auth` (l'id du compte est la clé)
 * et avant le calcul des droits.
 */
export const backofficeThrottle = limiter.define('backoffice', (ctx) =>
  limiter
    .allowRequests(BACKOFFICE_REQUESTS_PER_MINUTE)
    .every('1 minute')
    .usingKey(`backoffice_${ctx.auth.getUserOrFail().id}`)
)
