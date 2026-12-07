import { quoteColumn, QueryBuilderError } from './identifier'

/** Les fonctions d'agrégation autorisées. */
export type AggregateFunction = 'count' | 'countDistinct' | 'sum' | 'avg' | 'min' | 'max'

/**
 * L'expression SQL d'une agrégation. PostgreSQL renvoie COUNT et SUM en grand entier (bigint)
 * et AVG en décimal exact (numeric), que le module pg transmet sous forme de chaînes ("3").
 * La conversion (::integer, ::double precision) les fait arriver en vrais nombres.
 */
export const aggregateExpression = (fn: AggregateFunction, column: string): string => {
  if (column === '*') {
    if (fn !== 'count') throw new QueryBuilderError(`Only count can be applied to *, not ${fn}`)
    return 'COUNT(*)::integer'
  }
  const quoted = quoteColumn(column)
  switch (fn) {
    case 'count':
      return `COUNT(${quoted})::integer`
    case 'countDistinct':
      return `COUNT(DISTINCT ${quoted})::integer`
    case 'sum':
      return `SUM(${quoted})::double precision`
    case 'avg':
      return `AVG(${quoted})::double precision`
    case 'min':
      return `MIN(${quoted})`
    case 'max':
      return `MAX(${quoted})`
    default:
      // Un appelant en JavaScript pourrait passer n'importe quelle chaîne.
      throw new QueryBuilderError(`Invalid aggregate function: ${JSON.stringify(fn)}`)
  }
}
