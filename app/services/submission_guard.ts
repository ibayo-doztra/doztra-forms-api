import { randomUUID } from 'node:crypto'
import encryption from '@adonisjs/core/services/encryption'

/**
 * Nom du champ leurre envoyé avec une réponse (PRD D19) : invisible pour un humain, il doit
 * rester vide. Un robot qui remplit tous les champs le remplit aussi.
 */
export const HONEYPOT_FIELD = 'website'

/**
 * Délai minimal entre l'ouverture du formulaire et l'envoi : en dessous, ce n'est pas un humain.
 */
export const MIN_FILL_DELAY_MS = 3000

interface SubmissionTokenPayload {
  issuedAt: number
  nonce: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const purposeFor = (formId: string) => `form_submission:${formId}`

export interface SubmissionSignals {
  honeypot?: unknown
  token?: string
}

/**
 * Anti-robots de l'envoi d'une réponse (PRD D19, E4-05). Le jeton contient l'heure d'ouverture
 * du formulaire et un aléa, chiffrés et liés à ce formulaire.
 * - Pas d'expiration : un visiteur qui laisse la page ouverte longtemps ne doit pas perdre sa
 *   réponse.
 * - Usage unique : l'aléa est enregistré avec la réponse (`responses.submission_nonce`,
 *   unique), et un jeton déjà consommé ne compte plus. Un robot doit donc relire le formulaire
 *   avant chaque envoi, ce qui le soumet à la limite de lecture.
 */
export default class SubmissionGuard {
  static issueToken(formId: string, issuedAt: number = Date.now()): string {
    const payload: SubmissionTokenPayload = { issuedAt, nonce: randomUUID() }
    return encryption.encrypt(payload, undefined, purposeFor(formId))
  }

  /**
   * Aléa du jeton pour un envoi qui semble humain, `null` pour un robot probable : leurre
   * rempli, jeton absent, illisible, d'un autre formulaire ou trop récent. Le contrôle d'usage
   * unique se fait à l'insertion, dans la transaction de l'envoi.
   */
  static humanNonce(formId: string, { honeypot, token }: SubmissionSignals): string | null {
    if (honeypot !== undefined && honeypot !== null && honeypot !== '') return null
    if (!token) return null

    const payload = encryption.decrypt<SubmissionTokenPayload>(token, purposeFor(formId))
    if (!payload || typeof payload.issuedAt !== 'number') return null
    if (typeof payload.nonce !== 'string' || !UUID.test(payload.nonce)) return null

    return Date.now() - payload.issuedAt >= MIN_FILL_DELAY_MS ? payload.nonce : null
  }
}
