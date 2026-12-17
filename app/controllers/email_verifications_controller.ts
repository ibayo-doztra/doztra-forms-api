import type { HttpContext } from '@adonisjs/core/http'
import EmailVerificationService from '#services/email_verification_service'
import { resendVerificationValidator, verifyEmailValidator } from '#validators/email_verification'

export default class EmailVerificationsController {
  /**
   * Confirme l'adresse : 204, puis le frontend invite à se connecter (aucune session ouverte).
   */
  async store({ request, response }: HttpContext) {
    const { token } = await request.validateUsing(verifyEmailValidator)

    await EmailVerificationService.verify(token)

    return response.noContent()
  }

  /**
   * Renvoie le lien de confirmation. 202 quel que soit l'email : inscrit ou non, déjà confirmé
   * ou non.
   */
  async resend({ request, response }: HttpContext) {
    const { email } = await request.validateUsing(resendVerificationValidator)

    await EmailVerificationService.resend(email)

    return response.accepted({ data: { status: 'queued' } })
  }
}
