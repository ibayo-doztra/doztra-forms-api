import { Exception } from '@adonisjs/core/exceptions'

/**
 * Erreur métier : son message, en français, est renvoyé tel quel au client.
 *
 *   throw new BusinessException('Ce formulaire est fermé aux nouvelles réponses.', 409)
 *
 * Réservée aux statuts 4xx : une panne (5xx) n'a pas de message métier, le client reçoit le
 * message générique et le détail part dans le journal.
 */
export default class BusinessException extends Exception {
  static code = 'E_BUSINESS'

  constructor(message: string, status: number) {
    super(message, { status: assertClientStatus(status), code: BusinessException.code })
  }
}

function assertClientStatus(status: number): number {
  if (!Number.isInteger(status) || status < 400 || status > 499) {
    throw new RangeError(`BusinessException attend un statut 4xx, reçu ${status}.`)
  }
  return status
}
