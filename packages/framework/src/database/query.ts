import { checkOperator, type ComparisonOperator, compileWhere, type Condition } from './condition'
import { quoteColumn, quoteName, quoteSelectable, QueryBuilderError } from './identifier'
import { checkCount, type CompiledQuery, Params, type SqlValue } from './sql'

/** Une colonne à sélectionner ("title", "journeys.*"), ou des alias : { authorId: 'author_id' }. */
export type Selection = string | Readonly<Record<string, string>>

export type Direction = 'asc' | 'desc'

/** Tout ce qui décrit une requête SELECT. Les noms y sont déjà vérifiés et mis entre guillemets. */
interface QueryState {
  table: string
  columns: readonly string[]
  conditions: readonly Condition[]
  orders: readonly string[]
  limit: number | undefined
  offset: number | undefined
}

/**
 * Une requête SELECT, construite morceau par morceau. Elle est immuable : chaque
 * méthode renvoie une nouvelle requête, l'originale ne change pas. On peut donc
 * partir d'une requête de base et en tirer plusieurs (le total, puis une page).
 */
export class Query {
  readonly #state: QueryState

  constructor(table: string, state?: QueryState) {
    this.#state = state ?? {
      table: quoteName(table),
      columns: [],
      conditions: [],
      orders: [],
      limit: undefined,
      offset: undefined,
    }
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

  /** Le texte SQL et ses valeurs, sans rien exécuter : pour les tests et le débogage. */
  toSQL(): CompiledQuery {
    const state = this.#state
    const params = new Params()
    const columns = state.columns.length === 0 ? '*' : state.columns.join(', ')
    let text = `SELECT ${columns} FROM ${state.table}`
    text += compileWhere(state.conditions, params)
    if (state.orders.length > 0) text += ` ORDER BY ${state.orders.join(', ')}`
    if (state.limit !== undefined) text += ` LIMIT ${params.add(state.limit)}`
    if (state.offset !== undefined) text += ` OFFSET ${params.add(state.offset)}`
    return { text, values: params.values }
  }

  #where(condition: Condition): Query {
    return this.#with({ conditions: [...this.#state.conditions, condition] })
  }

  // Immuable : une nouvelle requête avec les champs modifiés, l'originale ne change pas.
  #with(changes: Partial<QueryState>): Query {
    return new Query(this.#state.table, { ...this.#state, ...changes })
  }
}
