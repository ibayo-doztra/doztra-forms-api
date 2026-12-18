import type Form from '#models/form'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { EditorFormSchema } from '#services/form_service'

/**
 * Formulaire ouvert dans l'éditeur du propriétaire : schéma préparé par
 * `FormService.editorSchema` (lecture tolérante, mot de passe d'accès ré-attaché). Jamais pour
 * un visiteur.
 */
export default class FormEditorTransformer extends BaseTransformer<Form> {
  constructor(
    resource: Form,
    protected schema: EditorFormSchema
  ) {
    super(resource)
  }

  toObject() {
    return {
      ...this.pick(this.resource, [
        'id',
        'title',
        'description',
        'status',
        'createdAt',
        'updatedAt',
      ]),
      schema: this.schema,
    }
  }
}
