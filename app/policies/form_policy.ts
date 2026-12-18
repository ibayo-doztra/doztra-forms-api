import type User from '#models/user'
import type Form from '#models/form'
import { BasePolicy } from '@adonisjs/bouncer'
import { AuthorizationResponse } from '@adonisjs/bouncer'
import type { AuthorizerResponse } from '@adonisjs/bouncer/types'
import { ERROR_MESSAGES } from '#exceptions/messages'

/**
 * Droits d'un créateur sur un formulaire : le propriétaire seul (PRD §5, plus de RLS).
 *
 * Second verrou : les routes cherchent déjà le formulaire avec le filtre `owner_id` (scope
 * `ownedBy`), qui donne 404 pour le formulaire d'un autre. Un refus répond aussi 404, pour ne
 * jamais révéler qu'un formulaire existe. Le backoffice n'utilise pas cette policy.
 */
export default class FormPolicy extends BasePolicy {
  view(user: User, form: Form): AuthorizerResponse {
    return isOwner(user, form)
  }

  update(user: User, form: Form): AuthorizerResponse {
    return isOwner(user, form)
  }

  delete(user: User, form: Form): AuthorizerResponse {
    return isOwner(user, form)
  }

  viewResponses(user: User, form: Form): AuthorizerResponse {
    return isOwner(user, form)
  }
}

function isOwner(user: User, form: Form): AuthorizerResponse {
  if (form.ownerId === user.id) return true
  return AuthorizationResponse.deny(ERROR_MESSAGES.notFound, 404)
}
