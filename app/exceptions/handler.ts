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

    if (httpError.code === 'E_VALIDATION_ERROR' && 'messages' in httpError) {
      return this.renderValidationErrorAsJSON(httpError, ctx)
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
}
