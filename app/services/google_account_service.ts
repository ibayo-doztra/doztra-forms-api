import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import EmailVerificationToken from '#models/email_verification_token'

/**
 * Profil Google utile au rapprochement (sous-ensemble de l'utilisateur Ally).
 */
export interface GoogleProfile {
  id: string
  email: string | null
  name: string | null
  emailVerified: boolean
}

/**
 * Refus métier du retour Google ; `reason` est le code transmis au frontend (/auth?error=…).
 */
export class GoogleSignInRefused extends Error {
  constructor(readonly reason: 'email_unverified' | 'account_conflict') {
    super(`Connexion Google refusée : ${reason}`)
  }
}

/**
 * Compte correspondant à un profil Google (PRD F-A4, R2) :
 * 1. par `google_id` ;
 * 2. sinon par email, si Google le certifie vérifié : le compte existant est relié à Google ;
 * 3. sinon création d'un compte sans mot de passe, adresse confirmée.
 */
export default class GoogleAccountService {
  static async resolve(profile: GoogleProfile): Promise<User> {
    return db.transaction(async (trx) => {
      const linked = await User.query({ client: trx }).where('google_id', profile.id).first()
      if (linked) return linked

      if (!profile.email || !profile.emailVerified) {
        throw new GoogleSignInRefused('email_unverified')
      }

      const existing = await User.query({ client: trx })
        .where('email', profile.email)
        .forUpdate()
        .first()

      if (!existing) {
        return User.create(
          {
            email: profile.email,
            fullName: profile.name,
            googleId: profile.id,
            password: null,
            emailVerifiedAt: DateTime.now(),
          },
          { client: trx }
        )
      }

      // Adresse déjà reliée à un autre compte Google : on ne remplace pas le lien.
      if (existing.googleId) throw new GoogleSignInRefused('account_conflict')

      // Compte jamais confirmé : quiconque a pu l'inscrire avec cette adresse (pré-détournement).
      // Google prouve la possession de l'adresse ; le mot de passe inconnu est retiré.
      if (!existing.emailVerifiedAt) {
        existing.password = null
        existing.emailVerifiedAt = DateTime.now()
        await EmailVerificationToken.query({ client: trx }).where('user_id', existing.id).delete()
      }

      existing.googleId = profile.id
      await existing.useTransaction(trx).save()
      return existing
    })
  }
}
