/**
 * HTML riche autorisé (PRD D18) : exactement la liste de `../doztra-forms/src/lib/sanitize-html.ts`
 * (DOMPurify). Les deux listes changent dans le même commit ; le frontend vérifie la parité en
 * important ce fichier.
 *
 * Fichier autonome, sans import : le frontend l'importe par son chemin. Ne pas y utiliser
 * d'alias `#…`.
 */
export const RICH_TEXT_ALLOWED_TAGS = [
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'a',
  'p',
  'br',
  'ul',
  'ol',
  'li',
  'blockquote',
  'h2',
  'h3',
  'span',
] as const

export const RICH_TEXT_ALLOWED_ATTRIBUTES = ['href', 'target', 'rel'] as const

/**
 * Schémas d'URL acceptés dans `href` (DOMPurify : `ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i`).
 */
export const RICH_TEXT_URL_SCHEMES = ['http', 'https', 'mailto'] as const

/**
 * Attributs posés sur chaque lien, comme le frontend.
 */
export const RICH_TEXT_LINK_TARGET = '_blank'
export const RICH_TEXT_LINK_REL = 'noopener noreferrer nofollow'
