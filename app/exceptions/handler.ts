import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import BusinessException from '#exceptions/business_exception'
import { ERROR_MESSAGES, messageForClientError } from '#exceptions/messages'
import { errors as limiterErrors } from '@adonisjs/limiter'
import { errors as bouncerErrors } from '@adonisjs/bouncer'

/**
 * Toutes les erreurs répondent { errors: [{ message }] } (422 : { errors: [{ field, message,
 * rule }] }). Seuls les messages métier et de validation sortent tels quels ; toute autre erreur
 * reçoit un message français choisi ici, et une panne (5xx) le message générique : jamais de
 * pile, de requête SQL ni de message du pilote (CLAUDE.md, règle 6). Le détail est journalisé
 * par report(), avec l'identifiant de requête.
 */
const DRIVE_KEY_ERRORS = new Set([
  'E_PATH_TRAVERSAL_DETECTED',
  'E_UNALLOWED_CHARACTERS',
  'E_INVALID_KEY',
])

/**
 * Cause racine d'une erreur du serveur de fichiers de Drive : fichier ou dossier inexistant.
 */
function isMissingFile(error: unknown): boolean {
  let cause: unknown = error
  while (cause && typeof cause === 'object' && 'cause' in cause && cause.cause) cause = cause.cause
  if (!cause || typeof cause !== 'object') return false
  const { code, message } = cause as { code?: unknown; message?: unknown }
  return (
    code === 'ENOENT' ||
    (typeof message === 'string' && message.includes('Cannot get metadata of a directory'))
  )
}

export default class HttpExceptionHandler extends ExceptionHandler {
  /**
   * Jamais de pile ni de page de débogage dans une réponse, même en dev : le détail est dans
   * le journal.
   */
  protected debug = false
  protected renderStatusPages = false

  async handle(error: unknown, ctx: HttpContext) {
    if (error instanceof BusinessException) {
      return this.respond(ctx, error.status, error.message)
    }

    // Limite de débit : le client sait quand réessayer (secondes), rien de plus.
    if (error instanceof limiterErrors.E_TOO_MANY_REQUESTS) {
      ctx.response.header('Retry-After', String(error.response.availableIn))
    }

    // Refus Bouncer : le statut choisi par la policy (404 pour un formulaire d'un autre) est
    // porté par sa réponse, pas par l'erreur (403 par défaut).
    if (error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE) {
      const status = error.response.status ?? error.status
      return this.respond(ctx, status, messageForClientError(status, error.code))
    }

    const httpError = this.toHttpError(error)

    // Chemin de fichier refusé par Drive (sortie du dossier, caractères interdits) : la
    // ressource n'existe pas, ce n'est pas une panne.
    // Fichier absent sous /uploads (image retirée ou remplacée) : 404, pas une panne.
    if (
      (httpError.code && DRIVE_KEY_ERRORS.has(httpError.code)) ||
      (httpError.code === 'E_CANNOT_SERVE_FILE' && isMissingFile(httpError))
    ) {
      return this.respond(ctx, 404, ERROR_MESSAGES.notFound)
    }

    if (httpError.code === 'E_VALIDATION_ERROR' && 'messages' in httpError) {
      return this.renderValidationErrors(httpError.messages, httpError.status, ctx)
    }

    if (httpError.status >= 400 && httpError.status <= 499) {
      return this.respond(
        ctx,
        httpError.status,
        messageForClientError(httpError.status, httpError.code)
      )
    }

    return this.respond(ctx, 500, ERROR_MESSAGES.generic)
  }

  async report(error: unknown, ctx: HttpContext) {
    return super.report(error, ctx)
  }

  private respond(ctx: HttpContext, status: number, message: string) {
    ctx.response.status(status).send({ errors: [{ message }] })
  }

  /**
   * 422 de validation : seulement `field`, `message` et `rule`. Les options de la règle (`meta` :
   * tailles, extensions…) ne sortent pas.
   */
  private renderValidationErrors(messages: unknown, status: number, ctx: HttpContext) {
    const errors = (Array.isArray(messages) ? messages : []).map(
      ({ field, message, rule }: { field?: string; message?: string; rule?: string }) => ({
        field,
        message,
        rule,
      })
    )
    ctx.response.status(status).send({ errors })
  }
}
