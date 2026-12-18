import type User from '#models/user'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class UserTransformer extends BaseTransformer<User> {
  toObject() {
    return this.pick(this.resource, [
      'id',
      'fullName',
      'email',
      'createdAt',
      'updatedAt',
      'initials',
    ])
  }

  /**
   * Utilisateur connecté (connexion, profil) : ajoute ses rôles, chargés au préalable par
   * `AuthenticationService.loadAccount`.
   */
  toAccount() {
    return { ...this.toObject(), roles: this.resource.roles.map(({ role }) => role) }
  }
}
