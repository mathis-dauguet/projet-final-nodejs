import { failure, issue, type ParseResult, Schema, success } from './schema'

/** Une liste de valeurs autorisées : au moins une, toutes des chaînes. */
export type EnumValues = readonly [string, ...string[]]

/** Une valeur parmi une liste fixe : `v.enum(['private', 'public'])` → 'private' | 'public'. */
export class EnumSchema<T extends string> extends Schema<T> {
  readonly #values: readonly T[]
  readonly #allowed: ReadonlySet<string>

  constructor(values: readonly T[]) {
    super()
    this.#values = values
    this.#allowed = new Set<string>(values)
  }

  check(value: unknown, path: string): ParseResult<T> {
    if (this.#isAllowed(value)) return success(value)
    if (value === undefined) return failure([issue(path, 'REQUIRED', 'Is required')])
    return failure([issue(path, 'NOT_ALLOWED', `Must be one of: ${this.#values.join(', ')}`)])
  }

  // Garde de type : si elle renvoie true, TypeScript sait que `value` est l'une des valeurs T.
  #isAllowed(value: unknown): value is T {
    return typeof value === 'string' && this.#allowed.has(value)
  }
}
