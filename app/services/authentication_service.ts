import { DateTime } from 'luxon'
import User from '#models/user'
import BusinessException from '#exceptions/business_exception'
import { ERROR_MESSAGES } from '#exceptions/messages'

/**
 * Connexion par email et mot de passe (PRD F-A3). L'ouverture de la session reste dans le
 * contrôleur (elle dépend du contexte HTTP) ; ici, les règles métier.
 */
export default class AuthenticationService {
  /**
   * Vérifie les identifiants, puis seulement l'adresse confirmée : un compte non confirmé n'est
   * révélé qu'à qui connaît son mot de passe. Note la date de connexion et charge les rôles.
   */
  static async attempt(email: string, password: string): Promise<User> {
    const user = await User.verifyCredentials(email, password)

    if (!user.emailVerifiedAt) {
      throw new BusinessException(ERROR_MESSAGES.emailNotConfirmed, 403)
    }

    user.lastSignInAt = DateTime.now()
    await user.save()

    return AuthenticationService.loadAccount(user)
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
