import vine from '@vinejs/vine'
import { FORM_TEMPLATES } from '#data/form_templates'

/**
 * Création depuis un modèle de la page « Exemples » : slug parmi la liste fermée des modèles.
 */
export const createFromTemplateValidator = vine.create({
  slug: vine.enum(FORM_TEMPLATES.map((template) => template.slug)),
})
