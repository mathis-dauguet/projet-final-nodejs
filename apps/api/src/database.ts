import { PostgresDatabase } from 'framework'
import { config } from './config'

/**
 * La base de l'application, exportée une seule fois. Le kernel l'ouvre au démarrage
 * (et refuse de démarrer si elle ne répond pas) puis la ferme à l'arrêt.
 */
export const db = PostgresDatabase.fromUrl(config.databaseUrl)
