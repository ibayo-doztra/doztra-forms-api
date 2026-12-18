import { DateTime } from 'luxon'
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import BusinessException from '#exceptions/business_exception'
import { ERROR_MESSAGES } from '#exceptions/messages'

/**
 * Connexion (PRD F-A3, F-A4) : règles communes au mot de passe et à Google.
 */
export default class AuthenticationService {
  /**
   * Vérifie les identifiants, puis seulement l'adresse confirmée : un compte non confirmé n'est
   * révélé qu'à qui connaît son mot de passe. Charge les rôles.
   */
  static async attempt(email: string, password: string): Promise<User> {
    const user = await User.verifyCredentials(email, password)

    if (!user.emailVerifiedAt) {
      throw new BusinessException(ERROR_MESSAGES.emailNotConfirmed, 403)
    }

    return AuthenticationService.loadAccount(user)
  }

  /**
   * Ouvre la session : login() régénère l'identifiant de session, puis la session est marquée
   * au nom de l'utilisateur pour pouvoir détruire toutes ses sessions (suppression du compte).
   * Note la date de connexion.
   */
  static async openSession({ auth, session }: Pick<HttpContext, 'auth' | 'session'>, user: User) {
    user.lastSignInAt = DateTime.now()
    await user.save()

    await auth.use('web').login(user)
    await session.tag(user.id)
  }

  /**
   * Données de l'utilisateur connecté renvoyées au frontend (`UserTransformer` variante
   * `toAccount`) : les rôles décident de l'affichage du backoffice.
   */
  static async loadAccount(user: User): Promise<User> {
    await user.load('roles')
    return user
  }
}
