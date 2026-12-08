import pg from 'pg'
import type { Database } from '../core/types'
import type { Executor } from './execute'
import { Query } from './query'

/** Une connexion prise au pool, à rendre avec release() (release(true) la détruit). */
export interface PoolClientLike extends Executor {
  release(destroy?: boolean): void
}

/** Le pool de connexions : ce que fournit pg.Pool, et ce que les tests imitent. */
export interface PoolLike extends Executor {
  connect(): Promise<PoolClientLike>
  end(): Promise<void>
}

/** Une transaction en cours : ses requêtes passent toutes par la même connexion. */
export class Transaction {
  readonly #client: PoolClientLike

  constructor(client: PoolClientLike) {
    this.#client = client
  }

  table(name: string): Query {
    return Query.table(name, this.#client)
  }
}

/**
 * La base PostgreSQL du framework : un pool de connexions, des requêtes, des transactions.
 * Elle respecte l'interface Database du kernel, qui l'ouvre au démarrage et la ferme à l'arrêt.
 * Elle ne connaît ni la requête HTTP, ni le contrôleur, ni le format de la réponse.
 */
export class PostgresDatabase implements Database {
  readonly #pool: PoolLike

  constructor(pool: PoolLike) {
    this.#pool = pool
  }

  /** Crée la base à partir de la chaîne de connexion (config.databaseUrl). Rien n'est ouvert avant connect(). */
  static fromUrl(connectionString: string): PostgresDatabase {
    return new PostgresDatabase(new pg.Pool({ connectionString }))
  }

  /** Vérifie que la base répond : appelé par le kernel au démarrage, qui refuse de démarrer sinon. */
  async connect(): Promise<void> {
    await this.#pool.query('SELECT 1', [])
  }

  /** Ferme toutes les connexions : appelé par le kernel à l'arrêt. */
  close(): Promise<void> {
    return this.#pool.end()
  }

  /** Une requête sur `name`, exécutée par le pool. */
  table(name: string): Query {
    return Query.table(name, this.#pool)
  }

  /**
   * Exécute `work` dans une transaction : tout est validé (COMMIT) si `work` réussit,
   * tout est annulé (ROLLBACK) si une erreur est levée, et l'erreur est relancée.
   * Les requêtes doivent passer par `trx.table()`, pas par `db.table()`.
   */
  async transaction<T>(work: (trx: Transaction) => Promise<T>): Promise<T> {
    const client = await this.#pool.connect()
    let broken = false
    try {
      await client.query('BEGIN', [])
      const result = await work(new Transaction(client))
      await client.query('COMMIT', [])
      return result
    } catch (error) {
      try {
        await client.query('ROLLBACK', [])
      } catch {
        // La connexion ne répond plus : elle sera détruite au lieu d'être rendue au pool.
        broken = true
      }
      throw error
    } finally {
      client.release(broken)
    }
  }
}
