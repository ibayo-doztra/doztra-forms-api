import vine from '@vinejs/vine'

export const verifyEmailValidator = vine.create({
  // Jeton base64url de 32 octets : 43 caractères.
  token: vine
    .string()
    .trim()
    .minLength(20)
    .maxLength(128)
    .regex(/^[\w-]+$/),
})

export const resendVerificationValidator = vine.create({
  email: vine.string().trim().email().maxLength(254),
})
