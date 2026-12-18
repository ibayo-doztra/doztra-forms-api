import sanitizeHtml from 'sanitize-html'
import {
  RICH_TEXT_ALLOWED_ATTRIBUTES,
  RICH_TEXT_ALLOWED_TAGS,
  RICH_TEXT_LINK_REL,
  RICH_TEXT_LINK_TARGET,
  RICH_TEXT_URL_SCHEMES,
} from '#data/rich_text_policy'

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [...RICH_TEXT_ALLOWED_TAGS],
  // Attributs permis sur toutes les balises autorisées, comme DOMPurify (`ALLOWED_ATTR`).
  allowedAttributes: { '*': [...RICH_TEXT_ALLOWED_ATTRIBUTES] },
  allowedSchemes: [...RICH_TEXT_URL_SCHEMES],
  allowedSchemesAppliedToAttributes: ['href'],
  allowProtocolRelative: false,
  // Contenu des balises dangereuses jeté avec elles (script, style…), texte des autres gardé.
  disallowedTagsMode: 'discard',
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', {
      target: RICH_TEXT_LINK_TARGET,
      rel: RICH_TEXT_LINK_REL,
    }),
  },
}

/**
 * Assainit un HTML riche saisi par un créateur avant de l'enregistrer (PRD D18, S12) : même liste
 * de balises et d'attributs que l'affichage du frontend.
 */
export default class HtmlSanitizer {
  static clean(html: string): string {
    if (!html) return ''
    return sanitizeHtml(html, OPTIONS)
  }
}
