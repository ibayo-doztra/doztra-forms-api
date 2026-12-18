import { loginValidator } from '#validators/user'
import type { HttpContext } from '@adonisjs/core/http'
import AuthenticationService from '#services/authentication_service'
import UserTransformer from '#transformers/user_transformer'

export default class SessionsController {
  /**
   * Ouvre la session : l'identifiant de session est régénéré par login(), puis marqué au nom de
   * l'utilisateur pour pouvoir détruire toutes ses sessions (suppression du compte).
   */
  async store({ request, auth, session, serialize }: HttpContext) {
    const { email, password } = await request.validateUsing(loginValidator)

    const user = await AuthenticationService.attempt(email, password)
    await auth.use('web').login(user)
    await session.tag(user.id)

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
