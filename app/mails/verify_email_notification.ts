import { BaseMail } from '@adonisjs/mail'

export const VERIFY_EMAIL_SUBJECT = 'Confirmez votre adresse email — Doztra Forms'

/**
 * Email de confirmation d'adresse. Aucun contenu saisi par l'utilisateur n'y figure : seulement
 * le lien, construit par l'API à partir de FRONTEND_URL et d'un jeton aléatoire.
 */
export default class VerifyEmailNotification extends BaseMail {
  subject = VERIFY_EMAIL_SUBJECT

  constructor(
    private readonly to: string,
    private readonly verificationUrl: string
  ) {
    super()
  }

  prepare() {
    const url = this.verificationUrl
    this.message.to(this.to).subject(this.subject)
    this.message.text(
      [
        'Bonjour,',
        '',
        'Merci pour votre inscription sur Doztra Forms.',
        'Pour confirmer votre adresse email, ouvrez ce lien (valable 24 heures) :',
        url,
        '',
        'Si vous n’êtes pas à l’origine de cette inscription, ignorez cet email.',
      ].join('\n')
    )
    this.message.html(
      `<p>Bonjour,</p>
<p>Merci pour votre inscription sur Doztra Forms.</p>
<p><a href="${url}">Confirmer mon adresse email</a> (lien valable 24 heures)</p>
<p>Si vous n’êtes pas à l’origine de cette inscription, ignorez cet email.</p>`
    )
  }
}
