import { QueryBuilderError } from './identifier'

/** Une valeur envoyée à PostgreSQL, toujours comme paramètre lié ($1, $2...). */
export type SqlValue = string | number | boolean | Date | null

/** Une requête prête à être exécutée : le texte SQL et ses valeurs, séparés. */
export interface CompiledQuery {
  text: string
  values: SqlValue[]
}

/**
 * Les valeurs d'une requête en cours de compilation. add() range la valeur
 * et renvoie son marqueur ($1, $2...) : la valeur n'entre jamais dans le texte SQL.
 */
export class Params {
  readonly values: SqlValue[] = []

  add(value: SqlValue): string {
    this.values.push(value)
    return `$${this.values.length}`
  }
}

/** Un nombre entier positif ou nul (limit, offset). */
export const checkCount = (name: string, value: number): number => {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new QueryBuilderError(`${name} must be a non-negative integer, got ${String(value)}`)
  }
  return value
}
