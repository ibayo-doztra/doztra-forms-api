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
}

const purposeFor = (formId: string) => `form_submission:${formId}`

export interface SubmissionSignals {
  honeypot?: unknown
  token?: string
}

/**
 * Anti-robots de l'envoi d'une réponse (PRD D19, E4-05). Le jeton est l'heure d'ouverture du
 * formulaire, chiffrée et liée à ce formulaire. Il n'expire pas : un visiteur qui laisse la
 * page ouverte longtemps ne doit pas perdre sa réponse. Les limites de débit freinent la
 * réutilisation d'un jeton par un robot.
 */
export default class SubmissionGuard {
  static issueToken(formId: string, issuedAt: number = Date.now()): string {
    const payload: SubmissionTokenPayload = { issuedAt }
    return encryption.encrypt(payload, undefined, purposeFor(formId))
  }

  /**
   * `false` pour un robot probable : leurre rempli, jeton absent, illisible, d'un autre
   * formulaire ou trop récent.
   */
  static looksHuman(formId: string, { honeypot, token }: SubmissionSignals): boolean {
    if (honeypot !== undefined && honeypot !== null && honeypot !== '') return false
    if (!token) return false

    const payload = encryption.decrypt<SubmissionTokenPayload>(token, purposeFor(formId))
    if (!payload || typeof payload.issuedAt !== 'number') return false

    return Date.now() - payload.issuedAt >= MIN_FILL_DELAY_MS
  }
}
