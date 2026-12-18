/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

export type { Route, Path } from './schema.d.ts'

const placeholder: any = {}

const routes = {
  'drive.fs.serve': {
    methods: ["GET","HEAD"],
    pattern: '/uploads/*',
    tokens: [[0,"uploads"],[2,"*"]],
    types: placeholder as Registry['drive.fs.serve']['types'],
  },
  'health': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/health',
    tokens: [[0,"api"],[0,"v1"],[0,"health"]],
    types: placeholder as Registry['health']['types'],
  },
  'auth.signup': {
    methods: ["POST"],
    pattern: '/api/v1/auth/signup',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"signup"]],
    types: placeholder as Registry['auth.signup']['types'],
  },
  'auth.login': {
    methods: ["POST"],
    pattern: '/api/v1/auth/login',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"login"]],
    types: placeholder as Registry['auth.login']['types'],
  },
  'auth.verify_email': {
    methods: ["POST"],
    pattern: '/api/v1/auth/verify-email',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"verify-email"]],
    types: placeholder as Registry['auth.verify_email']['types'],
  },
  'auth.resend_verification': {
    methods: ["POST"],
    pattern: '/api/v1/auth/resend-verification',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"resend-verification"]],
    types: placeholder as Registry['auth.resend_verification']['types'],
  },
  'auth.google_redirect': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/auth/google/redirect',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"google"],[0,"redirect"]],
    types: placeholder as Registry['auth.google_redirect']['types'],
  },
  'auth.google_callback': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/auth/google/callback',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"google"],[0,"callback"]],
    types: placeholder as Registry['auth.google_callback']['types'],
  },
  'account.profile': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/account/profile',
    tokens: [[0,"api"],[0,"v1"],[0,"account"],[0,"profile"]],
    types: placeholder as Registry['account.profile']['types'],
  },
  'account.logout': {
    methods: ["POST"],
    pattern: '/api/v1/account/logout',
    tokens: [[0,"api"],[0,"v1"],[0,"account"],[0,"logout"]],
    types: placeholder as Registry['account.logout']['types'],
  },
  'forms.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/forms',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"]],
    types: placeholder as Registry['forms.index']['types'],
  },
  'forms.store': {
    methods: ["POST"],
    pattern: '/api/v1/forms',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"]],
    types: placeholder as Registry['forms.store']['types'],
  },
  'forms.store_from_template': {
    methods: ["POST"],
    pattern: '/api/v1/forms/from-template',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"],[0,"from-template"]],
    types: placeholder as Registry['forms.store_from_template']['types'],
  },
  'forms.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/forms/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"],[1,"id"]],
    types: placeholder as Registry['forms.show']['types'],
  },
  'forms.update': {
    methods: ["PUT"],
    pattern: '/api/v1/forms/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"],[1,"id"]],
    types: placeholder as Registry['forms.update']['types'],
  },
  'forms.update_status': {
    methods: ["PATCH"],
    pattern: '/api/v1/forms/:id/status',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"],[1,"id"],[0,"status"]],
    types: placeholder as Registry['forms.update_status']['types'],
  },
  'forms.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/forms/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"],[1,"id"]],
    types: placeholder as Registry['forms.destroy']['types'],
  },
  'forms.responses.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/forms/:id/responses',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"],[1,"id"],[0,"responses"]],
    types: placeholder as Registry['forms.responses.index']['types'],
  },
  'forms.branding.store': {
    methods: ["POST"],
    pattern: '/api/v1/forms/:id/branding/:kind',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"],[1,"id"],[0,"branding"],[1,"kind"]],
    types: placeholder as Registry['forms.branding.store']['types'],
  },
  'forms.branding.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/forms/:id/branding/:kind',
    tokens: [[0,"api"],[0,"v1"],[0,"forms"],[1,"id"],[0,"branding"],[1,"kind"]],
    types: placeholder as Registry['forms.branding.destroy']['types'],
  },
  'public.forms.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/public/forms/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"public"],[0,"forms"],[1,"id"]],
    types: placeholder as Registry['public.forms.show']['types'],
  },
  'public.forms.responses.store': {
    methods: ["POST"],
    pattern: '/api/v1/public/forms/:id/responses',
    tokens: [[0,"api"],[0,"v1"],[0,"public"],[0,"forms"],[1,"id"],[0,"responses"]],
    types: placeholder as Registry['public.forms.responses.store']['types'],
  },
  'backoffice.context': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/backoffice/context',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"context"]],
    types: placeholder as Registry['backoffice.context']['types'],
  },
  'backoffice.users.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/backoffice/users',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"users"]],
    types: placeholder as Registry['backoffice.users.index']['types'],
  },
  'backoffice.users.roles.grant': {
    methods: ["PUT"],
    pattern: '/api/v1/backoffice/users/:id/roles/:role',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"users"],[1,"id"],[0,"roles"],[1,"role"]],
    types: placeholder as Registry['backoffice.users.roles.grant']['types'],
  },
  'backoffice.users.roles.revoke': {
    methods: ["DELETE"],
    pattern: '/api/v1/backoffice/users/:id/roles/:role',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"users"],[1,"id"],[0,"roles"],[1,"role"]],
    types: placeholder as Registry['backoffice.users.roles.revoke']['types'],
  },
  'backoffice.users.permissions.update': {
    methods: ["PUT"],
    pattern: '/api/v1/backoffice/users/:id/permissions',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"users"],[1,"id"],[0,"permissions"]],
    types: placeholder as Registry['backoffice.users.permissions.update']['types'],
  },
  'backoffice.users.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/backoffice/users/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"users"],[1,"id"]],
    types: placeholder as Registry['backoffice.users.destroy']['types'],
  },
  'backoffice.forms.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/backoffice/forms',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"forms"]],
    types: placeholder as Registry['backoffice.forms.index']['types'],
  },
  'backoffice.forms.update_status': {
    methods: ["PATCH"],
    pattern: '/api/v1/backoffice/forms/:id/status',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"forms"],[1,"id"],[0,"status"]],
    types: placeholder as Registry['backoffice.forms.update_status']['types'],
  },
  'backoffice.forms.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/backoffice/forms/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"forms"],[1,"id"]],
    types: placeholder as Registry['backoffice.forms.destroy']['types'],
  },
  'backoffice.responses.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/backoffice/responses',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"responses"]],
    types: placeholder as Registry['backoffice.responses.index']['types'],
  },
  'backoffice.responses.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/backoffice/responses/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"responses"],[1,"id"]],
    types: placeholder as Registry['backoffice.responses.destroy']['types'],
  },
  'backoffice.audit_logs.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/backoffice/audit-logs',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"audit-logs"]],
    types: placeholder as Registry['backoffice.audit_logs.index']['types'],
  },
  'backoffice.stats': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/backoffice/stats',
    tokens: [[0,"api"],[0,"v1"],[0,"backoffice"],[0,"stats"]],
    types: placeholder as Registry['backoffice.stats']['types'],
  },
  'dashboard.stats': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/dashboard/stats',
    tokens: [[0,"api"],[0,"v1"],[0,"dashboard"],[0,"stats"]],
    types: placeholder as Registry['dashboard.stats']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
