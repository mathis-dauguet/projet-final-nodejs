import { QueryBuilderError } from './identifier'
import type { Params, SqlValue } from './sql'

/** Les opérateurs de comparaison autorisés. Aucun autre ne peut entrer dans le SQL. */
export type ComparisonOperator = '=' | '<>' | '<' | '<=' | '>' | '>=' | 'like' | 'ilike'

const OPERATORS: ReadonlySet<string> = new Set(['=', '<>', '<', '<=', '>', '>=', 'like', 'ilike'])

/** Vérifie un opérateur (un appelant en JavaScript pourrait passer n'importe quelle chaîne). */
export const checkOperator = (operator: string): string => {
  if (!OPERATORS.has(operator)) throw new QueryBuilderError(`Invalid operator: ${JSON.stringify(operator)}`)
  return operator.toUpperCase()
}

/** Les langues de la recherche plein texte. 'simple' ne retire ni les mots courants ni les terminaisons. */
export type SearchLanguage = 'french' | 'english' | 'simple'

const LANGUAGES: ReadonlySet<string> = new Set(['french', 'english', 'simple'])

/** Vérifie la langue : elle entre dans le SQL sous forme de texte, comme dans l'index de recherche. */
export const checkLanguage = (language: string): string => {
  if (!LANGUAGES.has(language)) throw new QueryBuilderError(`Invalid search language: ${JSON.stringify(language)}`)
  return language
}

/**
 * Une condition du WHERE, gardée sous forme de données : les noms sont déjà
 * vérifiés et mis entre guillemets, les valeurs restent à part jusqu'à la compilation.
 */
export type Condition =
  | { kind: 'compare'; column: string; operator: string; value: Exclude<SqlValue, null> }
  | { kind: 'in'; column: string; values: readonly Exclude<SqlValue, null>[] }
  | { kind: 'null'; column: string; negate: boolean }
  | { kind: 'search'; columns: readonly string[]; language: string; term: string }

const compileOne = (condition: Condition, params: Params): string => {
  switch (condition.kind) {
    case 'compare':
      return `${condition.column} ${condition.operator} ${params.add(condition.value)}`
    case 'in':
      // "IN ()" est invalide en SQL : une liste vide ne correspond à aucune ligne.
      if (condition.values.length === 0) return 'FALSE'
      return `${condition.column} IN (${condition.values.map((value) => params.add(value)).join(', ')})`
    case 'null':
      return `${condition.column} IS ${condition.negate ? 'NOT ' : ''}NULL`
    case 'search':
      // Même expression que l'index journeys_search_idx : sinon PostgreSQL ne l'utiliserait pas.
      return `to_tsvector('${condition.language}', ${condition.columns.join(" || ' ' || ")}) @@ plainto_tsquery('${condition.language}', ${params.add(condition.term)})`
  }
}

/** " WHERE a = $1 AND b IS NULL", ou une chaîne vide s'il n'y a aucune condition. */
export const compileWhere = (conditions: readonly Condition[], params: Params): string =>
  conditions.length === 0 ? '' : ` WHERE ${conditions.map((condition) => compileOne(condition, params)).join(' AND ')}`
