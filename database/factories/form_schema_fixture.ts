import type { FormSchemaDocument } from '#types/form_schema'

/**
 * Schéma de démonstration partagé par les factories et le seeder : un champ de chaque famille
 * (texte, email, choix, cases, note) et une règle de visibilité conditionnelle.
 */
export function demoFormSchema(): FormSchemaDocument {
  return {
    fields: [
      { id: 'nom', type: 'short_text', label: 'Votre nom', required: true },
      { id: 'email', type: 'email', label: 'Votre email', required: true },
      {
        id: 'venue',
        type: 'multiple_choice',
        label: 'Serez-vous présent ?',
        required: true,
        options: ['Oui', 'Non'],
      },
      {
        id: 'ateliers',
        type: 'checkboxes',
        label: 'Ateliers',
        required: false,
        options: ['Design', 'Code', 'Produit'],
        visibleIf: { fieldId: 'venue', operator: 'equals', value: 'Oui' },
      },
      { id: 'note', type: 'rating', label: 'Votre intérêt', required: false, max: 5 },
    ],
    settings: {
      access: { visibility: 'public', closeAt: null, captcha: false },
      submission: {
        confirmationMessage: 'Merci pour votre réponse !',
        allowMultiple: true,
        maxResponses: null,
      },
      notifications: { emailOnSubmit: false },
    },
  }
}
