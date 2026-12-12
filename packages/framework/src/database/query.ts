import { type AggregateFunction, aggregateExpression } from './aggregate'
import {
  checkLanguage,
  checkOperator,
  type ComparisonOperator,
  compileWhere,
  type Condition,
  type SearchLanguage,
} from './condition'
import { type Schema, v } from '../validation/index'
import { Executable, type Executor } from './execute'
import { quoteColumn, quoteName, quoteSelectable, QueryBuilderError } from './identifier'
import { checkCount, type CompiledQuery, Params, type SqlValue } from './sql'
import { DeleteQuery, InsertQuery, type Row, UpdateQuery } from './write'

/** Une colonne à sélectionner ("title", "journeys.*"), ou des alias : { authorId: 'author_id' }. */
export type Selection = string | Readonly<Record<string, string>>

export type Direction = 'asc' | 'desc'

/** Une condition du HAVING : sur le résultat d'une agrégation, après le regroupement. */
interface Having {
  expression: string
  operator: string
  value: Exclude<SqlValue, null>
}

/** Tout ce qui décrit une requête SELECT. Les noms y sont déjà vérifiés et mis entre guillemets. */
interface QueryState {
  executor: Executor | undefined
  table: string
  columns: readonly string[]
  joins: readonly string[]
  conditions: readonly Condition[]
  groups: readonly string[]
  havings: readonly Having[]
  orders: readonly string[]
  limit: number | undefined
  offset: number | undefined
}

// La ligne renvoyée par count().
const countRow = v.object({ count: v.number().int() })

/**
 * Une requête SELECT, construite morceau par morceau. Elle est immuable : chaque
 * méthode renvoie une nouvelle requête, l'originale ne change pas. On peut donc
 * partir d'une requête de base et en tirer plusieurs (le total, puis une page).
 *
 * Le constructeur est privé : on passe par Query.table() (ou db.table()), qui vérifie le nom.
 */
export class Query extends Executable {
  readonly #state: QueryState

  private constructor(state: QueryState) {
    super()
    this.#state = state
  }

  /** Une requête sur `table`. Sans `executor`, elle ne sait que se compiler (toSQL). */
  static table(name: string, executor?: Executor): Query {
    return new Query({
      executor,
      table: quoteName(name),
      columns: [],
      joins: [],
      conditions: [],
      groups: [],
      havings: [],
      orders: [],
      limit: undefined,
      offset: undefined,
    })
  }

  protected get executor(): Executor | undefined {
    return this.#state.executor
  }

  /** Colonnes à sélectionner. S'ajoutent à celles déjà choisies ; toutes (*) si aucune. */
  select(...selections: Selection[]): Query {
    const columns = selections.flatMap((selection) =>
      typeof selection === 'string'
        ? [quoteSelectable(selection)]
        : Object.entries(selection).map(([alias, column]) => `${quoteColumn(column)} AS ${quoteName(alias)}`),
    )
    return this.#with({ columns: [...this.#state.columns, ...columns] })
  }

  /**
   * Ajoute une agrégation aux colonnes sélectionnées : aggregate('countDistinct', 'steps.id', 'stepsCount').
   * Avec plusieurs jointures, préférer countDistinct : chaque jointure multiplie les lignes.
   */
  aggregate(fn: AggregateFunction, column: string, alias: string): Query {
    return this.#with({ columns: [...this.#state.columns, `${aggregateExpression(fn, column)} AS ${quoteName(alias)}`] })
  }

  /** Jointure interne : seules les lignes qui ont une correspondance dans `table` sont gardées. */
  join(table: string, left: string, operator: ComparisonOperator, right: string): Query {
    return this.#join('INNER JOIN', table, left, operator, right)
  }

  /** Jointure externe gauche : toutes les lignes sont gardées, avec NULL quand `table` n'a pas de correspondance. */
  leftJoin(
    table: string,
    left: string,
    operator: ComparisonOperator,
    right: string,
    options: { whereNull?: string } = {},
  ): Query {
    return this.#join('LEFT JOIN', table, left, operator, right, options.whereNull)
  }

  /** Condition `colonne opérateur valeur`. La valeur part toujours en paramètre lié. */
  where(column: string, operator: ComparisonOperator, value: Exclude<SqlValue, null>): Query {
    // "= NULL" n'est jamais vrai en SQL : il faut whereNull().
    if (value === null) throw new QueryBuilderError('Use whereNull() or whereNotNull() to compare with NULL')
    return this.#where({ kind: 'compare', column: quoteColumn(column), operator: checkOperator(operator), value })
  }

  /** La colonne vaut l'une des valeurs. Une liste vide ne correspond à aucune ligne. */
  whereIn(column: string, values: readonly Exclude<SqlValue, null>[]): Query {
    return this.#where({ kind: 'in', column: quoteColumn(column), values: [...values] })
  }

  whereNull(column: string): Query {
    return this.#where({ kind: 'null', column: quoteColumn(column), negate: false })
  }

  whereNotNull(column: string): Query {
    return this.#where({ kind: 'null', column: quoteColumn(column), negate: true })
  }

  /**
   * Recherche plein texte sur une ou plusieurs colonnes. Le terme part en paramètre lié ;
   * la langue et les colonnes doivent être celles d'un index de recherche pour qu'il serve.
   */
  whereSearch(columns: readonly string[], term: string, language: SearchLanguage = 'french'): Query {
    if (columns.length === 0) throw new QueryBuilderError('whereSearch() needs at least one column')
    return this.#where({ kind: 'search', columns: columns.map(quoteColumn), language: checkLanguage(language), term })
  }

  /** Regroupe les lignes, pour les agrégations : une ligne par valeur des colonnes. */
  groupBy(...columns: string[]): Query {
    return this.#with({ groups: [...this.#state.groups, ...columns.map(quoteColumn)] })
  }

  /** Condition sur une agrégation, après le regroupement : having('count', 'steps.id', '>', 0). */
  having(fn: AggregateFunction, column: string, operator: ComparisonOperator, value: Exclude<SqlValue, null>): Query {
    const having: Having = { expression: aggregateExpression(fn, column), operator: checkOperator(operator), value }
    return this.#with({ havings: [...this.#state.havings, having] })
  }

  /** Tri. Le sens n'accepte que "asc" ou "desc" : rien d'autre n'entre dans le SQL. */
  orderBy(column: string, direction: Direction = 'asc'): Query {
    if (direction !== 'asc' && direction !== 'desc') {
      throw new QueryBuilderError(`Invalid sort direction: ${JSON.stringify(direction)}`)
    }
    return this.#with({ orders: [...this.#state.orders, `${quoteColumn(column)} ${direction.toUpperCase()}`] })
  }

  /** Nombre maximal de lignes. Envoyé en paramètre lié. */
  limit(count: number): Query {
    return this.#with({ limit: checkCount('limit', count) })
  }

  /** Nombre de lignes à sauter (pagination). Envoyé en paramètre lié. */
  offset(count: number): Query {
    return this.#with({ offset: checkCount('offset', count) })
  }

  /** Insère une ou plusieurs lignes. À appeler sur la table seule : db.table('users').insert({...}). */
  insert(rows: Row | readonly Row[]): InsertQuery {
    this.#onlyTable('insert', false)
    return InsertQuery.create(this.#state.executor, this.#state.table, Array.isArray(rows) ? rows : [rows])
  }

  /** Modifie les lignes qui vérifient les where(). Refusé sans where(). */
  update(values: Row): UpdateQuery {
    this.#onlyTable('update', true)
    return UpdateQuery.create(this.#state.executor, this.#state.table, values, this.#state.conditions)
  }

  /** Supprime les lignes qui vérifient les where(). Refusé sans where(). */
  delete(): DeleteQuery {
    this.#onlyTable('delete', true)
    return DeleteQuery.create(this.#state.executor, this.#state.table, this.#state.conditions)
  }

  /** La première ligne (avec LIMIT 1), ou undefined. */
  override first(): Promise<unknown>
  override first<T>(schema: Schema<T>): Promise<T | undefined>
  override async first<T>(schema?: Schema<T>): Promise<unknown> {
    const page = this.limit(1)
    const rows = schema === undefined ? await page.get() : await page.get(schema)
    return rows[0]
  }

  /**
   * Le nombre de lignes de la requête, sans tri ni pagination : le total à renvoyer
   * avec une page. Les filtres, jointures et regroupements sont gardés.
   */
  async count(): Promise<number> {
    const counted = new Query({ ...this.#state, columns: ['1'], orders: [], limit: undefined, offset: undefined })
    const inner = counted.toSQL()
    const total = new CountQuery(this.#state.executor, {
      text: `SELECT COUNT(*)::integer AS "count" FROM (${inner.text}) AS "rows"`,
      values: inner.values,
    })
    const row = await total.first(countRow)
    // COUNT(*) renvoie toujours une ligne : son absence serait un bug de la base ou du pilote.
    if (row === undefined) throw new QueryBuilderError('count() returned no row')
    return row.count
  }

  /** Le texte SQL et ses valeurs, sans rien exécuter : pour les tests et le débogage. */
  toSQL(): CompiledQuery {
    const state = this.#state
    const params = new Params()
    const columns = state.columns.length === 0 ? '*' : state.columns.join(', ')
    // L'ordre des clauses est celui imposé par SQL ; les paramètres sont numérotés dans ce même ordre.
    let text = `SELECT ${columns} FROM ${state.table}`
    for (const join of state.joins) text += ` ${join}`
    text += compileWhere(state.conditions, params)
    if (state.groups.length > 0) text += ` GROUP BY ${state.groups.join(', ')}`
    if (state.havings.length > 0) {
      const havings = state.havings.map((having) => `${having.expression} ${having.operator} ${params.add(having.value)}`)
      text += ` HAVING ${havings.join(' AND ')}`
    }
    if (state.orders.length > 0) text += ` ORDER BY ${state.orders.join(', ')}`
    if (state.limit !== undefined) text += ` LIMIT ${params.add(state.limit)}`
    if (state.offset !== undefined) text += ` OFFSET ${params.add(state.offset)}`
    return { text, values: params.values }
  }

  #join(
    kind: string,
    table: string,
    left: string,
    operator: ComparisonOperator,
    right: string,
    nullColumn?: string,
  ): Query {
    let join = `${kind} ${quoteName(table)} ON ${quoteColumn(left)} ${checkOperator(operator)} ${quoteColumn(right)}`
    if (nullColumn !== undefined) join += ` AND ${quoteColumn(nullColumn)} IS NULL`
    return this.#with({ joins: [...this.#state.joins, join] })
  }

  /**
   * insert(), update() et delete() ignoreraient sans prévenir un select(), un orderBy() ou un limit() :
   * on refuse tout ce qui ne leur sert pas. update() et delete() gardent les where().
   */
  #onlyTable(method: string, allowWhere: boolean): void {
    const state = this.#state
    const used: string[] = []
    if (state.columns.length > 0) used.push('select')
    if (state.joins.length > 0) used.push('join')
    if (!allowWhere && state.conditions.length > 0) used.push('where')
    if (state.groups.length > 0) used.push('groupBy')
    if (state.havings.length > 0) used.push('having')
    if (state.orders.length > 0) used.push('orderBy')
    if (state.limit !== undefined) used.push('limit')
    if (state.offset !== undefined) used.push('offset')
    if (used.length > 0) throw new QueryBuilderError(`${method}() cannot be combined with: ${used.join(', ')}`)
  }

  #where(condition: Condition): Query {
    return this.#with({ conditions: [...this.#state.conditions, condition] })
  }

  // Immuable : une nouvelle requête avec les champs modifiés, l'originale ne change pas.
  #with(changes: Partial<QueryState>): Query {
    return new Query({ ...this.#state, ...changes })
  }
}

/** La requête de count() : un SQL déjà compilé, exécuté sur le même pool ou la même transaction. */
class CountQuery extends Executable {
  readonly #executor: Executor | undefined
  readonly #compiled: CompiledQuery

  constructor(executor: Executor | undefined, compiled: CompiledQuery) {
    super()
    this.#executor = executor
    this.#compiled = compiled
  }

  protected get executor(): Executor | undefined {
    return this.#executor
  }

  toSQL(): CompiledQuery {
    return this.#compiled
  }
}
