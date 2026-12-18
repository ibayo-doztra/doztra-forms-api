import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'health': { paramsTuple?: []; params?: {} }
    'auth.signup': { paramsTuple?: []; params?: {} }
    'auth.login': { paramsTuple?: []; params?: {} }
    'auth.verify_email': { paramsTuple?: []; params?: {} }
    'auth.resend_verification': { paramsTuple?: []; params?: {} }
    'auth.google_redirect': { paramsTuple?: []; params?: {} }
    'auth.google_callback': { paramsTuple?: []; params?: {} }
    'account.profile': { paramsTuple?: []; params?: {} }
    'account.logout': { paramsTuple?: []; params?: {} }
    'forms.index': { paramsTuple?: []; params?: {} }
    'forms.store': { paramsTuple?: []; params?: {} }
    'forms.store_from_template': { paramsTuple?: []; params?: {} }
    'forms.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'forms.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'forms.update_status': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'forms.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'forms.responses.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'forms.branding.store': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'kind': ParamValue} }
    'forms.branding.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'kind': ParamValue} }
    'public.forms.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'public.forms.responses.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.context': { paramsTuple?: []; params?: {} }
    'backoffice.users.index': { paramsTuple?: []; params?: {} }
    'backoffice.users.roles.grant': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'role': ParamValue} }
    'backoffice.users.roles.revoke': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'role': ParamValue} }
    'backoffice.users.permissions.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.users.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.forms.index': { paramsTuple?: []; params?: {} }
    'backoffice.forms.update_status': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.forms.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.responses.index': { paramsTuple?: []; params?: {} }
    'backoffice.responses.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.audit_logs.index': { paramsTuple?: []; params?: {} }
    'backoffice.stats': { paramsTuple?: []; params?: {} }
    'dashboard.stats': { paramsTuple?: []; params?: {} }
  }
  GET: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'health': { paramsTuple?: []; params?: {} }
    'auth.google_redirect': { paramsTuple?: []; params?: {} }
    'auth.google_callback': { paramsTuple?: []; params?: {} }
    'account.profile': { paramsTuple?: []; params?: {} }
    'forms.index': { paramsTuple?: []; params?: {} }
    'forms.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'forms.responses.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'public.forms.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.context': { paramsTuple?: []; params?: {} }
    'backoffice.users.index': { paramsTuple?: []; params?: {} }
    'backoffice.forms.index': { paramsTuple?: []; params?: {} }
    'backoffice.responses.index': { paramsTuple?: []; params?: {} }
    'backoffice.audit_logs.index': { paramsTuple?: []; params?: {} }
    'backoffice.stats': { paramsTuple?: []; params?: {} }
    'dashboard.stats': { paramsTuple?: []; params?: {} }
  }
  HEAD: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'health': { paramsTuple?: []; params?: {} }
    'auth.google_redirect': { paramsTuple?: []; params?: {} }
    'auth.google_callback': { paramsTuple?: []; params?: {} }
    'account.profile': { paramsTuple?: []; params?: {} }
    'forms.index': { paramsTuple?: []; params?: {} }
    'forms.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'forms.responses.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'public.forms.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.context': { paramsTuple?: []; params?: {} }
    'backoffice.users.index': { paramsTuple?: []; params?: {} }
    'backoffice.forms.index': { paramsTuple?: []; params?: {} }
    'backoffice.responses.index': { paramsTuple?: []; params?: {} }
    'backoffice.audit_logs.index': { paramsTuple?: []; params?: {} }
    'backoffice.stats': { paramsTuple?: []; params?: {} }
    'dashboard.stats': { paramsTuple?: []; params?: {} }
  }
  POST: {
    'auth.signup': { paramsTuple?: []; params?: {} }
    'auth.login': { paramsTuple?: []; params?: {} }
    'auth.verify_email': { paramsTuple?: []; params?: {} }
    'auth.resend_verification': { paramsTuple?: []; params?: {} }
    'account.logout': { paramsTuple?: []; params?: {} }
    'forms.store': { paramsTuple?: []; params?: {} }
    'forms.store_from_template': { paramsTuple?: []; params?: {} }
    'forms.branding.store': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'kind': ParamValue} }
    'public.forms.responses.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PUT: {
    'forms.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.users.roles.grant': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'role': ParamValue} }
    'backoffice.users.permissions.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PATCH: {
    'forms.update_status': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.forms.update_status': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  DELETE: {
    'forms.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'forms.branding.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'kind': ParamValue} }
    'backoffice.users.roles.revoke': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'role': ParamValue} }
    'backoffice.users.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.forms.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'backoffice.responses.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}