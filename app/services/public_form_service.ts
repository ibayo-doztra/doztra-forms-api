import FormModel from '#models/form'
import type Form from '#models/form'
import FormSchemaService from '#services/form_schema_service'
import BrandingService from '#services/branding_service'
import SubmissionGuard from '#services/submission_guard'
import type { FormField } from '#types/form_schema'

/**
 * Ce qu'un visiteur reçoit en plus du titre et de la description (PRD F-P1, règle 13). Jamais
 * le propriétaire, les réglages, le mot de passe ni le chemin interne des fichiers.
 */
export type PublicFormDetails = {
  schema: {
    fields: FormField[]
    branding: { logoUrl: string | null; backgroundUrl: string | null }
  }
  passwordRequired: boolean
  closeAt: string | null
  submissionToken: string
}

export default class PublicFormService {
  /**
   * Formulaire **publié** : même 404 pour un id inconnu, un brouillon ou un id mal formé
   * (`firstOrFail`, matcher UUID de la route).
   */
  static async findPublished(id: string): Promise<{ form: Form; details: PublicFormDetails }> {
    const form = await FormModel.query()
      .where('id', id)
      .where('status', 'published')
      .preload('secret')
      .firstOrFail()

    const schema = await FormSchemaService.safeParse(form.schema)
    const { fields, branding } = FormSchemaService.publicSafe(schema)
    const { logoUrl, backgroundUrl } = await BrandingService.withUrls(branding)

    return {
      form,
      details: {
        schema: { fields, branding: { logoUrl, backgroundUrl } },
        passwordRequired: Boolean(form.secret?.accessPassword),
        closeAt: schema.settings?.access.closeAt ?? null,
        submissionToken: SubmissionGuard.issueToken(form.id),
      },
    }
  }
}
