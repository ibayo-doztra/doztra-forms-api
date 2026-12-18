import SubmissionGuard, { MIN_FILL_DELAY_MS } from '#services/submission_guard'

/**
 * Signaux d'un visiteur humain pour l'envoi d'une réponse (E4-05) : jeton de formulaire ouvert
 * depuis plus longtemps que le délai minimal, champ leurre absent.
 */
export function asHuman(formId: string) {
  return {
    submissionToken: SubmissionGuard.issueToken(formId, Date.now() - MIN_FILL_DELAY_MS - 1000),
  }
}
