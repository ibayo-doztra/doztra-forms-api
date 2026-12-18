import type Response from '#models/response'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * Réponse d'un visiteur, pour son créateur : valeurs par id de champ, date d'envoi.
 */
export default class ResponseTransformer extends BaseTransformer<Response> {
  toObject() {
    return this.pick(this.resource, ['id', 'data', 'submittedAt'])
  }
}
