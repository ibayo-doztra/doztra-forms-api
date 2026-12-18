/**
 * Messages d'erreur renvoyés au client, en français, prêts à afficher. Une seule source :
 * le gestionnaire d'erreurs et les services s'y réfèrent, jamais de texte en double.
 */
export const ERROR_MESSAGES = {
  generic: 'Une erreur est survenue. Veuillez réessayer.',
  badRequest: 'Requête invalide.',
  unauthenticated: 'Vous devez être connecté pour continuer.',
  forbidden: "Vous n'avez pas accès à cette ressource.",
  notFound: 'Ressource introuvable.',
  payloadTooLarge: 'La requête est trop volumineuse.',
  unsupportedMediaType: 'Format de requête non pris en charge.',
  tooManyRequests: 'Trop de tentatives. Patientez quelques minutes avant de réessayer.',
  invalidCredentials: 'Email ou mot de passe incorrect.',
  emailNotConfirmed: "Votre adresse email n'est pas encore confirmée. Consultez votre boîte mail.",
  formClosed: 'Ce formulaire est fermé aux nouvelles réponses.',
  formWrongPassword: 'Mot de passe incorrect.',
  formFull: 'Le nombre maximum de réponses a été atteint.',
  responseTooLarge: 'La réponse est trop volumineuse.',
  backofficeSelf: 'Vous ne pouvez pas modifier votre propre compte depuis le backoffice.',
  backofficeSelfDelete: 'Vous ne pouvez pas supprimer votre propre compte.',
  backofficeSuperadminOnly: 'Seul un super-admin peut gérer un compte ou un rôle super-admin.',
  serviceUnavailable: 'Service momentanément indisponible. Veuillez réessayer.',
} as const

const BY_CODE: Record<string, string> = {
  E_INVALID_CREDENTIALS: ERROR_MESSAGES.invalidCredentials,
}

const BY_STATUS: Record<number, string> = {
  400: ERROR_MESSAGES.badRequest,
  401: ERROR_MESSAGES.unauthenticated,
  403: ERROR_MESSAGES.forbidden,
  404: ERROR_MESSAGES.notFound,
  413: ERROR_MESSAGES.payloadTooLarge,
  415: ERROR_MESSAGES.unsupportedMediaType,
  429: ERROR_MESSAGES.tooManyRequests,
}

/**
 * Message d'une erreur client (4xx) qui n'est pas une erreur métier : choisi par code puis par
 * statut, jamais repris du message d'origine (souvent en anglais, parfois trop bavard).
 */
export function messageForClientError(status: number, code?: string): string {
  return (code && BY_CODE[code]) || BY_STATUS[status] || ERROR_MESSAGES.badRequest
}
