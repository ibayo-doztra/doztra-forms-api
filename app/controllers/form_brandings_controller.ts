import type { HttpContext } from '@adonisjs/core/http'
import FormPolicy from '#policies/form_policy'
import FormService from '#services/form_service'
import BrandingService, { type BrandingKind } from '#services/branding_service'
import { uploadBrandingValidator } from '#validators/branding'

/**
 * Logo et image de couverture d'un formulaire (PRD F-F7). `kind` est limité à `logo` ou
 * `background` par la route.
 */
export default class FormBrandingsController {
  /**
   * Envoi multipart (champ `file`) : 200 `{ data: { kind, path, url } }`.
   */
  async store({ auth, bouncer, params, request, serialize }: HttpContext) {
    const form = await FormService.findOwned(auth.getUserOrFail(), params.id)
    await bouncer.with(FormPolicy).authorize('update', form)
    const kind = params.kind as BrandingKind

    const { file } = await request.validateUsing(uploadBrandingValidator, { meta: { kind } })

    return serialize(await BrandingService.upload(form, kind, file))
  }

  async destroy({ auth, bouncer, params, response }: HttpContext) {
    const form = await FormService.findOwned(auth.getUserOrFail(), params.id)
    await bouncer.with(FormPolicy).authorize('update', form)

    await BrandingService.remove(form, params.kind as BrandingKind)

    return response.noContent()
  }
}
