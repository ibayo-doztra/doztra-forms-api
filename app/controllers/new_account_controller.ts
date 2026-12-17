import type { HttpContext } from '@adonisjs/core/http'
import { signupValidator } from '#validators/user'
import SignupService from '#services/signup_service'
import UserTransformer from '#transformers/user_transformer'

export default class NewAccountController {
  /**
   * Crée le compte et envoie l'email de confirmation, sans ouvrir de session : la connexion
   * n'est possible qu'après confirmation de l'adresse.
   */
  async store({ request, response, serialize }: HttpContext) {
    const { fullName, email, password } = await request.validateUsing(signupValidator)

    const user = await SignupService.register({ fullName: fullName ?? null, email, password })

    response.status(201)
    return serialize(UserTransformer.transform(user))
  }
}
