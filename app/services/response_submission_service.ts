import { timingSafeEqual } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import FormModel from '#models/form'
import FormSecret from '#models/form_secret'
import Response from '#models/response'
import BusinessException from '#exceptions/business_exception'
import { ERROR_MESSAGES } from '#exceptions/messages'
import FormSchemaService from '#services/form_schema_service'
import { invalidDataMessage, validateResponseData } from '#services/response_data_validator'
import { DEFAULT_CONFIRMATION_MESSAGE } from '#services/form_schema_service'

/**
 * Taille maximale des valeurs d'une réponse, en JSON (PRD S17).
 */
export const MAX_RESPONSE_BYTES = 100 * 1024

export interface ResponseSubmission {
  data: Record<string, unknown>
  password?: string
}

/**
 * Ce que le visiteur voit après l'envoi : réglages du formulaire révélés seulement ici.
 */
export type SubmissionReceipt = {
  confirmationMessage: string
  redirectUrl: string | null
}

/**
 * Envoi d'une réponse par un visiteur (PRD F-P2, règle 5). Contrôles dans l'ordre :
 * publié → non fermé → mot de passe → plafond → validation des champs ; puis insertion. Le tout
 * dans une transaction, formulaire verrouillé : deux envois simultanés ne peuvent pas dépasser
 * le plafond.
 */
export default class ResponseSubmissionService {
  static async submit(formId: string, input: ResponseSubmission): Promise<SubmissionReceipt> {
    if (Buffer.byteLength(JSON.stringify(input.data)) > MAX_RESPONSE_BYTES) {
      throw new BusinessException(ERROR_MESSAGES.responseTooLarge, 413)
    }

    return db.transaction(async (trx) => {
      const form = await FormModel.query({ client: trx })
        .where('id', formId)
        .where('status', 'published')
        .forUpdate()
        .firstOrFail()
      const schema = await FormSchemaService.safeParse(form.schema)
      const settings = schema.settings

      if (isClosed(settings?.access.closeAt)) {
        throw new BusinessException(ERROR_MESSAGES.formClosed, 403)
      }

      const secret = await FormSecret.query({ client: trx }).where('form_id', form.id).first()
      if (secret?.accessPassword && !samePassword(input.password ?? '', secret.accessPassword)) {
        throw new BusinessException(ERROR_MESSAGES.formWrongPassword, 403)
      }

      const maxResponses = settings?.submission.maxResponses
      if (maxResponses) {
        const [{ total }] = await Response.query({ client: trx })
          .where('form_id', form.id)
          .count('* as total')
          .pojo<{ total: string | number }>()
        if (Number(total) >= maxResponses) {
          throw new BusinessException(ERROR_MESSAGES.formFull, 403)
        }
      }

      const validation = validateResponseData(schema.fields, input.data)
      if (!validation.valid) {
        throw new BusinessException(invalidDataMessage(validation.issues), 422)
      }

      await Response.create({ formId: form.id, data: validation.data }, { client: trx })

      return {
        confirmationMessage:
          settings?.submission.confirmationMessage || DEFAULT_CONFIRMATION_MESSAGE,
        redirectUrl: settings?.submission.redirectUrl || null,
      }
    })
  }
}

/**
 * Date de fermeture passée. Une date illisible ne ferme pas le formulaire.
 */
function isClosed(closeAt: string | null | undefined): boolean {
  if (!closeAt) return false
  const time = Date.parse(closeAt)
  return !Number.isNaN(time) && time <= Date.now()
}

/**
 * Comparaison en temps constant des octets saisis et attendus. Seule la longueur peut se
 * déduire du temps de réponse ; les essais sont de toute façon limités par IP et formulaire.
 */
function samePassword(given: string, expected: string): boolean {
  const givenBytes = Buffer.from(given, 'utf8')
  const expectedBytes = Buffer.from(expected, 'utf8')
  if (givenBytes.length !== expectedBytes.length) {
    timingSafeEqual(expectedBytes, expectedBytes)
    return false
  }
  return timingSafeEqual(givenBytes, expectedBytes)
}
