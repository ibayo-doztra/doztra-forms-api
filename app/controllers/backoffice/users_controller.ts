import type { HttpContext } from '@adonisjs/core/http'
import BackofficeUserService from '#services/backoffice_user_service'
import BackofficeUserTransformer from '#transformers/backoffice_user_transformer'
import { listUsersValidator, updatePermissionsValidator } from '#validators/backoffice'
import { pageParams } from '#helpers/pagination'
import type { Role } from '#models/user_role'

/**
 * Comptes de la plateforme (PRD F-B2). Permission vérifiée par le middleware de la route ;
 * règles propres aux comptes dans `BackofficeUserService`.
 */
export default class UsersController {
  /**
   * `?page=&perPage=&search=` : les plus récents d'abord.
   */
  async index({ request, serialize }: HttpContext) {
    const input = await request.validateUsing(listUsersValidator)

    const result = await BackofficeUserService.paginate(pageParams(input), input.search)

    return serialize(BackofficeUserTransformer.paginate(result.all(), result.getMeta()))
  }

  async grantRole({ auth, backoffice, params, serialize }: HttpContext) {
    const user = await BackofficeUserService.grantRole(
      auth.getUserOrFail(),
      backoffice!,
      params.id,
      params.role as Role
    )
    return serialize(BackofficeUserTransformer.transform(user))
  }

  async revokeRole({ auth, backoffice, params, serialize }: HttpContext) {
    const user = await BackofficeUserService.revokeRole(
      auth.getUserOrFail(),
      backoffice!,
      params.id,
      params.role as Role
    )
    return serialize(BackofficeUserTransformer.transform(user))
  }

  async updatePermissions({ auth, backoffice, params, request, serialize }: HttpContext) {
    const { permissions } = await request.validateUsing(updatePermissionsValidator)

    const user = await BackofficeUserService.updatePermissions(
      auth.getUserOrFail(),
      backoffice!,
      params.id,
      permissions
    )
    return serialize(BackofficeUserTransformer.transform(user))
  }

  async destroy({ auth, backoffice, params, response }: HttpContext) {
    await BackofficeUserService.delete(auth.getUserOrFail(), backoffice!, params.id)
    return response.noContent()
  }
}
