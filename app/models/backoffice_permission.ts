import { BackofficePermissionSchema } from '#database/schema'
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'

/**
 * Sections et niveaux du backoffice : chaque couple correspond à une colonne booléenne
 * (`forms_delete` → `formsDelete`). Source unique pour le validateur et le contrôle d'accès.
 */
export const BACKOFFICE_SECTIONS = ['users', 'forms', 'responses', 'audit', 'stats'] as const
export const BACKOFFICE_LEVELS = ['read', 'write', 'delete'] as const

export type BackofficeSection = (typeof BACKOFFICE_SECTIONS)[number]
export type BackofficeLevel = (typeof BACKOFFICE_LEVELS)[number]
export type PermissionKey = `${BackofficeSection}${Capitalize<BackofficeLevel>}`

export function permissionKey(section: BackofficeSection, level: BackofficeLevel): PermissionKey {
  return `${section}${level.charAt(0).toUpperCase()}${level.slice(1)}` as PermissionKey
}

export const PERMISSION_KEYS: PermissionKey[] = BACKOFFICE_SECTIONS.flatMap((section) =>
  BACKOFFICE_LEVELS.map((level) => permissionKey(section, level))
)

export default class BackofficePermission extends BackofficePermissionSchema {
  static selfAssignPrimaryKey = true

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  allows(section: BackofficeSection, level: BackofficeLevel): boolean {
    return this[permissionKey(section, level)] === true
  }
}
