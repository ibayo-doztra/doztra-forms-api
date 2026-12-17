import User from '#models/user'
import { signupValidator } from '#validators/user'
import type { HttpContext } from '@adonisjs/core/http'
import UserTransformer from '#transformers/user_transformer'

export default class NewAccountController {
  /**
   * Crée le compte sans ouvrir de session : la connexion vient après la confirmation de
   * l'adresse (E2-01, E2-02).
   */
  async store({ request, response, serialize }: HttpContext) {
    const { fullName, email, password } = await request.validateUsing(signupValidator)

    const user = await User.create({ fullName, email, password })

    response.status(201)
    return serialize(UserTransformer.transform(user))
  }
}
