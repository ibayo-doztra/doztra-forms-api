import vine from '@vinejs/vine'
import type { FieldContext } from '@vinejs/vine/types'
import { COMMON_PASSWORDS } from '#validators/rules/common_passwords'

/**
 * Refuse un mot de passe trop courant ou trop faible (PRD S1, F-A1) : liste de mots de passe
 * courants, un seul caractère répété, ou reprise de l'email.
 * Message : clé `password.strong` de start/validator.ts.
 */
function isWeak(password: string, email: unknown): boolean {
  const normalized = password.toLowerCase()
  if (COMMON_PASSWORDS.has(normalized)) return true
  if (/^(.)\1+$/.test(password)) return true
  if (typeof email === 'string' && email.length > 0) {
    const lowerEmail = email.toLowerCase()
    const [localPart] = lowerEmail.split('@')
    if (normalized === lowerEmail || (localPart.length >= 4 && normalized.includes(localPart))) {
      return true
    }
  }
  return false
}

export const strongPasswordRule = vine.createRule(
  (value: unknown, _: undefined, field: FieldContext) => {
    if (typeof value !== 'string') return
    if (isWeak(value, field.parent?.email)) {
      field.report(
        'Ce mot de passe est trop courant ou trop faible. Choisissez-en un autre.',
        'strong',
        field
      )
    }
  }
)
