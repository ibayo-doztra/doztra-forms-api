import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import EmailVerificationService from '#services/email_verification_service'

export interface SignupInput {
  fullName: string | null
  email: string
  password: string
}

/**
 * Inscription (PRD F-A1, F-A2) : compte non confirmé + jeton dans la même transaction, puis
 * email de confirmation. Aucune session n'est ouverte, aucun rôle n'est accordé.
 */
export default class SignupService {
  static async register(input: SignupInput): Promise<User> {
    const { user, token } = await db.transaction(async (trx) => {
      const created = await User.create(
        { fullName: input.fullName, email: input.email, password: input.password },
        { client: trx }
      )
      return { user: created, token: await EmailVerificationService.issue(created, trx) }
    })

    await EmailVerificationService.send(user, token)
    return user
  }
}
