import { loginValidator } from '#validators/user'
import type { HttpContext } from '@adonisjs/core/http'
import AuthenticationService from '#services/authentication_service'
import UserTransformer from '#transformers/user_transformer'

export default class SessionsController {
  /**
   * Connexion par email et mot de passe : session par cookie, jamais de jeton.
   */
  async store({ request, auth, session, serialize }: HttpContext) {
    const { email, password } = await request.validateUsing(loginValidator)

    const user = await AuthenticationService.attempt(email, password)
    await AuthenticationService.openSession({ auth, session }, user)

    return serialize(UserTransformer.transform(user).useVariant('toAccount'))
  }

  /**
   * Ferme la session côté serveur : l'ancien cookie n'authentifie plus rien.
   */
  async destroy({ auth, session, response }: HttpContext) {
    await auth.use('web').logout()
    session.clear()

    return response.noContent()
  }
}
