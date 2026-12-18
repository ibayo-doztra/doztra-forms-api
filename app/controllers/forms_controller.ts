import type { HttpContext } from '@adonisjs/core/http'
import FormPolicy from '#policies/form_policy'
import FormService from '#services/form_service'
import FormTransformer from '#transformers/form_transformer'
import FormEditorTransformer from '#transformers/form_editor_transformer'
import {
  createFromTemplateValidator,
  updateFormStatusValidator,
  updateFormValidator,
} from '#validators/form'

/**
 * Formulaires du créateur connecté. Double verrou sur chaque formulaire : filtre propriétaire
 * dans la requête (404) puis FormPolicy.
 */
export default class FormsController {
  async index({ auth, serialize }: HttpContext) {
    const forms = await FormService.list(auth.getUserOrFail())

    return serialize(FormTransformer.transform(forms).useVariant('toListItem'))
  }

  async store({ auth, response, serialize }: HttpContext) {
    const form = await FormService.create(auth.getUserOrFail())

    response.status(201)
    return serialize(FormTransformer.transform(form))
  }

  async storeFromTemplate({ auth, request, response, serialize }: HttpContext) {
    const { slug } = await request.validateUsing(createFromTemplateValidator)

    const form = await FormService.createFromTemplate(auth.getUserOrFail(), slug)

    response.status(201)
    return serialize(FormTransformer.transform(form))
  }

  async show({ auth, bouncer, params, serialize }: HttpContext) {
    const form = await FormService.findOwned(auth.getUserOrFail(), params.id)
    await bouncer.with(FormPolicy).authorize('view', form)

    const schema = await FormService.editorSchema(form)
    return serialize(FormEditorTransformer.transform(form, schema))
  }

  async update({ auth, bouncer, params, request, serialize }: HttpContext) {
    const form = await FormService.findOwned(auth.getUserOrFail(), params.id)
    await bouncer.with(FormPolicy).authorize('update', form)
    const input = await request.validateUsing(updateFormValidator)

    const saved = await FormService.save(form, input)

    const schema = await FormService.editorSchema(saved)
    return serialize(FormEditorTransformer.transform(saved, schema))
  }

  async updateStatus({ auth, bouncer, params, request, serialize }: HttpContext) {
    const form = await FormService.findOwned(auth.getUserOrFail(), params.id)
    await bouncer.with(FormPolicy).authorize('update', form)
    const { status } = await request.validateUsing(updateFormStatusValidator)

    await FormService.setStatus(form, status)

    return serialize(FormTransformer.transform(form))
  }

  async destroy({ auth, bouncer, params, response }: HttpContext) {
    const form = await FormService.findOwned(auth.getUserOrFail(), params.id)
    await bouncer.with(FormPolicy).authorize('delete', form)

    await FormService.delete(form)

    return response.noContent()
  }
}
