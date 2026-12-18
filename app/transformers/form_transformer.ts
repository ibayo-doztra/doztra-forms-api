import type Form from '#models/form'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class FormTransformer extends BaseTransformer<Form> {
  /**
   * Formulaire sans son schéma : réponse de création.
   */
  toObject() {
    return this.pick(this.resource, [
      'id',
      'title',
      'description',
      'status',
      'createdAt',
      'updatedAt',
    ])
  }

  /**
   * Ligne de la liste du tableau de bord : nombre de réponses compté en SQL
   * (`withCount('responses')`).
   */
  toListItem() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'status', 'createdAt', 'updatedAt']),
      responseCount: Number(this.resource.$extras.responses_count ?? 0),
    }
  }
}
