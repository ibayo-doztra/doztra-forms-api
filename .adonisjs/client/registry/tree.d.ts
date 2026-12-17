/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  health: typeof routes['health']
  auth: {
    signup: typeof routes['auth.signup']
    login: typeof routes['auth.login']
    verifyEmail: typeof routes['auth.verifyEmail']
    resendVerification: typeof routes['auth.resendVerification']
  }
  account: {
    profile: typeof routes['account.profile']
    logout: typeof routes['account.logout']
  }
}
