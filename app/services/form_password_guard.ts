import { timingSafeEqual } from 'node:crypto'
import limiter from '@adonisjs/limiter/services/main'
import BusinessException from '#exceptions/business_exception'
import { ERROR_MESSAGES } from '#exceptions/messages'

/**
 * Mots de passe faux autorisés pour un couple adresse IP + formulaire (PRD S15).
 */
export const FORM_PASSWORD_ATTEMPTS = 10
const WINDOW = '10 mins'

/**
 * Contrôle du mot de passe d'accès d'un formulaire. Seuls les essais **faux** comptent
 * (`penalize`) ; au-delà de 10 en 10 minutes, 429 avec Retry-After, même pour le bon mot de
 * passe. Un bon mot de passe remet le compteur à zéro.
 */
export default class FormPasswordGuard {
  static async check(
    formId: string,
    clientIp: string,
    given: string,
    expected: string
  ): Promise<void> {
    const attempts = limiter.use({ requests: FORM_PASSWORD_ATTEMPTS, duration: WINDOW })
    const [throttled] = await attempts.penalize(`form_password_${clientIp}_${formId}`, () => {
      if (!samePassword(given, expected)) {
        throw new BusinessException(ERROR_MESSAGES.formWrongPassword, 403)
      }
    })
    if (throttled) throw throttled
  }
}

/**
 * Comparaison en temps constant des octets saisis et attendus. Seule la longueur peut se
 * déduire du temps de réponse ; les essais sont limités ci-dessus.
 */
function samePassword(given: string, expected: string): boolean {
  const givenBytes = Buffer.from(given, 'utf8')
  const expectedBytes = Buffer.from(expected, 'utf8')
  if (givenBytes.length !== expectedBytes.length) {
    timingSafeEqual(expectedBytes, expectedBytes)
    return false
  }
  return timingSafeEqual(givenBytes, expectedBytes)
}
