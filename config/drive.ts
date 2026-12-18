import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { defineConfig, services } from '@adonisjs/drive'

/**
 * Logo et image de couverture des formulaires (PRD D8) : disque local, en dev comme en
 * production. Les fichiers sont servis sous `/uploads/…`, même origine que le site : par l'API en
 * dev (relais du frontend), par le serveur web frontal en production. La base ne garde que le
 * chemin, jamais l'URL.
 */
export const UPLOADS_BASE_PATH = '/uploads'

const driveConfig = defineConfig({
  default: env.get('DRIVE_DISK', 'fs'),

  services: {
    fs: services.fs({
      location: env.get('DRIVE_LOCATION') || app.makePath('storage'),
      serveFiles: true,
      routeBasePath: UPLOADS_BASE_PATH,
      visibility: 'public',
    }),
  },
})

export default driveConfig

declare module '@adonisjs/drive/types' {
  export interface DriveDisks extends InferDriveDisks<typeof driveConfig> {}
}
