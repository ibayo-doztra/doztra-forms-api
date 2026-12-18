import vine from '@vinejs/vine'
import { paginationFields } from '#helpers/pagination'
import { PERMISSION_KEYS, type PermissionKey } from '#models/backoffice_permission'

/**
 * Liste des comptes : pagination et recherche sur l'email ou le nom.
 */
export const listUsersValidator = vine.create({
  ...paginationFields(),
  search: vine.string().trim().maxLength(200).optional(),
})

const permissionsShape = Object.fromEntries(
  PERMISSION_KEYS.map((key) => [key, vine.boolean({ strict: true })])
) as Record<PermissionKey, ReturnType<typeof vine.boolean>>

/**
 * Matrice complète des 15 permissions, en booléens JSON. Toute autre clé est ignorée : ni
 * `userId` ni `updatedBy` ne viennent du corps (CLAUDE.md, règle 14).
 */
export const updatePermissionsValidator = vine.create({
  permissions: vine.object(permissionsShape),
})

/**
 * Formulaires de tous les créateurs : pagination, recherche sur le titre ou l'email du
 * propriétaire, filtre de statut.
 */
export const listFormsValidator = vine.create({
  ...paginationFields(),
  search: vine.string().trim().maxLength(200).optional(),
  status: vine.enum(['draft', 'published'] as const).optional(),
})
