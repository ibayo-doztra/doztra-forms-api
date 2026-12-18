import vine from '@vinejs/vine'
import { strongPasswordRule } from '#validators/rules/password_strength'

/**
 * Règles communes : email et mot de passe (PRD S1 : 8 caractères au moins).
 */
const email = () => vine.string().trim().email().maxLength(254)
const password = () => vine.string().minLength(8).maxLength(128)

/**
 * Inscription : email libre (citext, donc insensible à la casse), mot de passe ni trop court ni
 * trop courant, confirmation identique.
 */
export const signupValidator = vine.create({
  // Nom laissé vide : enregistré comme absent (null), pas comme une chaîne vide.
  fullName: vine
    .string()
    .trim()
    .maxLength(120)
    .transform((value) => value || null)
    .nullable(),
  email: email().unique({ table: 'users', column: 'email' }),
  password: password().use(strongPasswordRule()),
  passwordConfirmation: vine.string().sameAs('password'),
})

/**
 * Validator to use before validating user credentials
 * during login
 */
export const loginValidator = vine.create({
  email: email(),
  password: vine.string(),
})
