import { compileWhere, type Condition } from './condition'
import { Executable, type Executor } from './execute'
import { quoteColumn, quoteSelectable, QueryBuilderError } from './identifier'
import { type CompiledQuery, Params, type SqlValue } from './sql'

/**
 * Une ligne à écrire : colonne → valeur. Une valeur `undefined` est ignorée (la colonne
 * n'est pas touchée), `null` vide la colonne. On peut donc passer directement la sortie
 * du validateur, où une clé facultative absente n'existe pas.
 */
export type Row = Readonly<Record<string, SqlValue | undefined>>

/** Les colonnes d'une ligne qui ont une valeur (undefined ignoré), dans l'ordre de la ligne. */
const definedEntries = (row: Row): [string, SqlValue][] =>
  Object.entries(row).filter((entry): entry is [string, SqlValue] => entry[1] !== undefined)

/** " RETURNING ..." ou une chaîne vide. */
const compileReturning = (columns: readonly string[]): string =>
  columns.length === 0 ? '' : ` RETURNING ${columns.join(', ')}`

/** update() et delete() sans where() toucheraient toute la table : refusé. */
const requireWhere = (method: string, conditions: readonly Condition[]): void => {
  if (conditions.length === 0) {
    throw new QueryBuilderError(`${method}() without where() would affect every row of the table`)
  }
}

const sameColumnsError = (index: number): QueryBuilderError =>
  new QueryBuilderError(`insert(): row ${index} does not have the same columns as row 0`)

interface InsertState {
  executor: Executor | undefined
  table: string
  columns: readonly string[]
  rows: readonly (readonly SqlValue[])[]
  returning: readonly string[]
}

/**
 * INSERT INTO ... VALUES ..., une ou plusieurs lignes.
 * Le constructeur est privé : on passe par create(), qui vérifie tout.
 */
export class InsertQuery extends Executable {
  readonly #state: InsertState

  private constructor(state: InsertState) {
    super()
    this.#state = state
  }

  protected get executor(): Executor | undefined {
    return this.#state.executor
  }

  /** `table` est déjà vérifiée et entre guillemets (elle vient d'une Query). */
  static create(executor: Executor | undefined, table: string, rows: readonly Row[]): InsertQuery {
    const first = rows[0]
    if (first === undefined) throw new QueryBuilderError('insert() needs at least one row')
    const columns = definedEntries(first).map(([column]) => column)
    if (columns.length === 0) throw new QueryBuilderError('insert() needs at least one column with a value')

    // Toutes les lignes doivent avoir les mêmes colonnes : un INSERT n'a qu'une liste de colonnes.
    const values = rows.map((row, index) => {
      const entries = new Map(definedEntries(row))
      if (entries.size !== columns.length) throw sameColumnsError(index)
      return columns.map((column) => {
        const value = entries.get(column)
        if (value === undefined) throw sameColumnsError(index)
        return value
      })
    })
    return new InsertQuery({ executor, table, columns: columns.map(quoteColumn), rows: values, returning: [] })
  }

  /** Colonnes renvoyées par PostgreSQL après l'écriture (par exemple l'identifiant créé). */
  returning(...columns: string[]): InsertQuery {
    return new InsertQuery({ ...this.#state, returning: [...this.#state.returning, ...columns.map(quoteSelectable)] })
  }

  toSQL(): CompiledQuery {
    const { table, columns, rows, returning } = this.#state
    const params = new Params()
    const tuples = rows.map((row) => `(${row.map((value) => params.add(value)).join(', ')})`).join(', ')
    const text = `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${tuples}${compileReturning(returning)}`
    return { text, values: params.values }
  }
}

interface UpdateState {
  executor: Executor | undefined
  table: string
  values: readonly (readonly [string, SqlValue])[]
  conditions: readonly Condition[]
  returning: readonly string[]
}

/** UPDATE ... SET ... WHERE ... : sans where(), refusé. Constructeur privé, comme InsertQuery. */
export class UpdateQuery extends Executable {
  readonly #state: UpdateState

  private constructor(state: UpdateState) {
    super()
    this.#state = state
  }

  protected get executor(): Executor | undefined {
    return this.#state.executor
  }

  /** `table` et `conditions` sont déjà vérifiées (elles viennent d'une Query). */
  static create(executor: Executor | undefined, table: string, values: Row, conditions: readonly Condition[]): UpdateQuery {
    requireWhere('update', conditions)
    const entries = definedEntries(values)
    if (entries.length === 0) throw new QueryBuilderError('update() needs at least one column with a value')
    const quoted = entries.map(([column, value]) => [quoteColumn(column), value] as const)
    return new UpdateQuery({ executor, table, values: quoted, conditions, returning: [] })
  }

  returning(...columns: string[]): UpdateQuery {
    return new UpdateQuery({ ...this.#state, returning: [...this.#state.returning, ...columns.map(quoteSelectable)] })
  }

  toSQL(): CompiledQuery {
    const { table, values, conditions, returning } = this.#state
    const params = new Params()
    // Les valeurs du SET passent avant celles du WHERE, dans l'ordre du texte SQL.
    const set = values.map(([column, value]) => `${column} = ${params.add(value)}`).join(', ')
    const where = compileWhere(conditions, params)
    return { text: `UPDATE ${table} SET ${set}${where}${compileReturning(returning)}`, values: params.values }
  }
}

interface DeleteState {
  executor: Executor | undefined
  table: string
  conditions: readonly Condition[]
  returning: readonly string[]
}

/** DELETE FROM ... WHERE ... : sans where(), refusé. Constructeur privé, comme InsertQuery. */
export class DeleteQuery extends Executable {
  readonly #state: DeleteState

  private constructor(state: DeleteState) {
    super()
    this.#state = state
  }

  protected get executor(): Executor | undefined {
    return this.#state.executor
  }

  /** `table` et `conditions` sont déjà vérifiées (elles viennent d'une Query). */
  static create(executor: Executor | undefined, table: string, conditions: readonly Condition[]): DeleteQuery {
    requireWhere('delete', conditions)
    return new DeleteQuery({ executor, table, conditions, returning: [] })
  }

  returning(...columns: string[]): DeleteQuery {
    return new DeleteQuery({ ...this.#state, returning: [...this.#state.returning, ...columns.map(quoteSelectable)] })
  }

  toSQL(): CompiledQuery {
    const { table, conditions, returning } = this.#state
    const params = new Params()
    const where = compileWhere(conditions, params)
    return { text: `DELETE FROM ${table}${where}${compileReturning(returning)}`, values: params.values }
  }
}
