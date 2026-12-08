import type { Issue, Schema } from '../validation/index'
import { QueryBuilderError } from './identifier'
import type { CompiledQuery, SqlValue } from './sql'

/** Ce que PostgreSQL renvoie : les lignes (encore inconnues) et le nombre de lignes touchées. */
export interface QueryResultLike {
  rows: unknown[]
  rowCount: number | null
}

/** Ce qui sait exécuter du SQL : le pool de connexions, ou la connexion d'une transaction. */
export interface Executor {
  query(text: string, values: SqlValue[]): Promise<QueryResultLike>
}

/**
 * Une ligne renvoyée par la base ne correspond pas au schéma donné à get() ou first().
 * C'est un bug du serveur (schéma et table désaccordés), pas une erreur du client : 500, pas 422.
 */
export class ResultError extends Error {
  readonly issues: Issue[]

  constructor(issues: Issue[]) {
    const where = issues.map((issue) => `${issue.path} ${issue.code}`).join(', ')
    super(`Database row does not match the expected schema: ${where}`)
    this.name = 'ResultError'
    this.issues = issues
  }
}

/** Vérifie chaque ligne avec le schéma ; le chemin d'une erreur commence par le numéro de ligne. */
const checkRows = <T>(rows: unknown[], schema: Schema<T>): T[] =>
  rows.map((row, index) => {
    const result = schema.check(row, String(index))
    if (!result.ok) throw new ResultError(result.issues)
    return result.value
  })

/**
 * Base des requêtes exécutables (SELECT, INSERT, UPDATE, DELETE). Les lignes renvoyées
 * sont `unknown`, sauf si on donne un schéma : elles sont alors vérifiées et typées.
 */
export abstract class Executable {
  abstract toSQL(): CompiledQuery

  /** Le pool ou la connexion de transaction ; undefined pour une requête construite seule (tests). */
  protected abstract get executor(): Executor | undefined

  /** Toutes les lignes renvoyées. */
  get(): Promise<unknown[]>
  get<T>(schema: Schema<T>): Promise<T[]>
  async get<T>(schema?: Schema<T>): Promise<unknown[] | T[]> {
    const { rows } = await this.execute()
    return schema === undefined ? rows : checkRows(rows, schema)
  }

  /** La première ligne renvoyée, ou undefined s'il n'y en a aucune. */
  first(): Promise<unknown>
  first<T>(schema: Schema<T>): Promise<T | undefined>
  async first<T>(schema?: Schema<T>): Promise<unknown> {
    const rows = schema === undefined ? await this.get() : await this.get(schema)
    return rows[0]
  }

  /** Exécute sans lire de ligne ; renvoie le nombre de lignes touchées (insérées, modifiées, supprimées). */
  async run(): Promise<number> {
    const { rowCount } = await this.execute()
    return rowCount ?? 0
  }

  protected execute(): Promise<QueryResultLike> {
    const executor = this.executor
    if (executor === undefined) throw new QueryBuilderError('This query is not attached to a database')
    const { text, values } = this.toSQL()
    return executor.query(text, values)
  }
}
