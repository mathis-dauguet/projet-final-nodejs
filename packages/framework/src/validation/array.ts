import { failure, issue, type Issue, joinPath, type ParseResult, Schema, success, wrongType } from './schema'

/** Une vérification sur le nombre d'éléments (min, max). */
interface Rule {
  code: string
  message: string
  test: (length: number) => boolean
}

/** Un tableau dont chaque élément est validé par le même schéma : `v.array(v.string())` → string[]. */
export class ArraySchema<T> extends Schema<T[]> {
  readonly #item: Schema<T>
  readonly #rules: readonly Rule[]

  constructor(item: Schema<T>, rules: readonly Rule[] = []) {
    super()
    this.#item = item
    this.#rules = rules
  }

  check(value: unknown, path: string): ParseResult<T[]> {
    if (!Array.isArray(value)) return wrongType(value, path, 'an array')

    const issues: Issue[] = this.#rules
      .filter((rule) => !rule.test(value.length))
      .map((rule) => issue(path, rule.code, rule.message))
    const items: T[] = []
    // Chaque élément est validé avec son chemin : "steps.0", "steps.1"...
    value.forEach((element: unknown, index) => {
      const result = this.#item.check(element, joinPath(path, index))
      if (result.ok) items.push(result.value)
      else issues.push(...result.issues)
    })
    return issues.length === 0 ? success(items) : failure(issues)
  }

  /** Nombre minimal d'éléments. */
  min(count: number): ArraySchema<T> {
    return this.#with({ code: 'TOO_FEW_ITEMS', message: `Must contain at least ${count} items`, test: (length) => length >= count })
  }

  /** Nombre maximal d'éléments. */
  max(count: number): ArraySchema<T> {
    return this.#with({ code: 'TOO_MANY_ITEMS', message: `Must contain at most ${count} items`, test: (length) => length <= count })
  }

  // Immuable : un nouveau schéma avec une règle de plus.
  #with(rule: Rule): ArraySchema<T> {
    return new ArraySchema(this.#item, [...this.#rules, rule])
  }
}
