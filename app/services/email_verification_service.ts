import { createHash, randomBytes } from 'node:crypto'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import mail from '@adonisjs/mail/services/main'
import logger from '@adonisjs/core/services/logger'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import EmailVerificationToken from '#models/email_verification_token'
import User from '#models/user'
import VerifyEmailNotification from '#mails/verify_email_notification'
import { frontendOrigin } from '#config/app'
import BusinessException from '#exceptions/business_exception'

export const TOKEN_TTL_HOURS = 24
export const INVALID_TOKEN_MESSAGE =
  'Ce lien de confirmation est invalide ou a expiré. Demandez-en un nouveau.'
const TOKEN_BYTES = 32

/**
 * Haché stocké en base : un vol de la base ne donne aucun lien de confirmation utilisable.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function verificationUrl(token: string): string {
  const url = new URL('/auth/verify', frontendOrigin)
  url.searchParams.set('token', token)
  return url.toString()
}

/**
 * Jetons de confirmation d'adresse : un seul jeton valide par compte (le dernier émis).
 */
export default class EmailVerificationService {
  /**
   * Crée un nouveau jeton et invalide les précédents. Renvoie le jeton en clair, à n'utiliser
   * que dans l'email.
   */
  static async issue(user: Pick<User, 'id'>, trx?: TransactionClientContract): Promise<string> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url')
    await EmailVerificationToken.query({ client: trx }).where('user_id', user.id).delete()
    await EmailVerificationToken.create(
      {
        userId: user.id,
        hash: hashToken(token),
        expiresAt: DateTime.now().plus({ hours: TOKEN_TTL_HOURS }),
      },
      { client: trx }
    )
    return token
  }

  /**
   * Met l'email en file. Un échec n'interrompt pas l'appelant : il est journalisé, et le
   * renvoi de confirmation permet de rattraper.
   */
  static async send(user: Pick<User, 'id' | 'email'>, token: string): Promise<void> {
    try {
      await mail.sendLater(new VerifyEmailNotification(user.email, verificationUrl(token)))
    } catch (error) {
      logger.error({ err: error, userId: user.id }, 'email de confirmation non envoyé')
    }
  }

  /**
   * Confirme l'adresse du jeton (PRD F-A2) et supprime tous les jetons du compte : un lien ne
   * sert qu'une fois. Jeton inconnu, déjà utilisé ou expiré : même message.
   */
  static async verify(token: string): Promise<void> {
    await db.transaction(async (trx) => {
      const stored = await EmailVerificationToken.query({ client: trx })
        .where('hash', hashToken(token))
        .forUpdate()
        .first()
      if (!stored || stored.isExpired) {
        throw new BusinessException(INVALID_TOKEN_MESSAGE, 400)
      }

      const user = await User.findOrFail(stored.userId, { client: trx })
      if (!user.emailVerifiedAt) {
        user.emailVerifiedAt = DateTime.now()
        await user.save()
      }
      await EmailVerificationToken.query({ client: trx }).where('user_id', user.id).delete()
    })
  }

  /**
   * Renvoie un lien si le compte existe et n'est pas confirmé. L'appelant répond de la même
   * façon dans tous les cas : la route ne doit pas révéler si un email est inscrit.
   */
  static async resend(email: string): Promise<void> {
    const user = await User.findBy('email', email)
    if (!user || user.emailVerifiedAt) return

    const token = await EmailVerificationService.issue(user)
    await EmailVerificationService.send(user, token)
  }
}
