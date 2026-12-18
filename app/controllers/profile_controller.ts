import type { HttpContext } from '@adonisjs/core/http'
import AuthenticationService from '#services/authentication_service'
import UserTransformer from '#transformers/user_transformer'

export default class ProfileController {
  /**
   * Profil de l'utilisateur connecté, même forme que la réponse de connexion.
   */
  async show({ auth, serialize }: HttpContext) {
    const user = await AuthenticationService.loadAccount(auth.getUserOrFail())

    return serialize(UserTransformer.transform(user).useVariant('toAccount'))
  }
}
