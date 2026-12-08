import { failure, issue, type Issue, type ParseResult, Schema, success, wrongType } from './schema'

/** Une vérification appliquée au nombre (int, min, positive...). */
interface Rule {
  code: string
  message: string
  test: (value: number) => boolean
}

export class NumberSchema extends Schema<number> {
  readonly #rules: readonly Rule[]
  readonly #coerce: boolean

  constructor(rules: readonly Rule[] = [], coerce = false) {
    super()
    this.#rules = rules
    this.#coerce = coerce
  }

  check(value: unknown, path: string): ParseResult<number> {
    // Avec coerce(), "42" devient 42. Une chaîne vide reste refusée : Number("") vaudrait 0.
    const input = this.#coerce && typeof value === 'string' && value.trim() !== '' ? Number(value) : value
    // NaN et Infinity sont de type "number" en JavaScript, mais ne sont pas des nombres utilisables.
    if (typeof input !== 'number' || !Number.isFinite(input)) return wrongType(value, path, 'a number')

    const issues: Issue[] = this.#rules
      .filter((rule) => !rule.test(input))
      .map((rule) => issue(path, rule.code, rule.message))
    return issues.length === 0 ? success(input) : failure(issues)
  }

  /** Nombre entier (sans partie décimale). */
  int(): NumberSchema {
    return this.#with({ code: 'NOT_INTEGER', message: 'Must be an integer', test: Number.isInteger })
  }

  /** Borne minimale, incluse. */
  min(minimum: number): NumberSchema {
    return this.#with({ code: 'TOO_SMALL', message: `Must be at least ${minimum}`, test: (value) => value >= minimum })
  }

  /** Borne maximale, incluse. */
  max(maximum: number): NumberSchema {
    return this.#with({ code: 'TOO_BIG', message: `Must be at most ${maximum}`, test: (value) => value <= maximum })
  }

  /** Strictement supérieur à 0. */
  positive(): NumberSchema {
    return this.#with({ code: 'NOT_POSITIVE', message: 'Must be greater than 0', test: (value) => value > 0 })
  }

  /** Strictement inférieur à 0. */
  negative(): NumberSchema {
    return this.#with({ code: 'NOT_NEGATIVE', message: 'Must be less than 0', test: (value) => value < 0 })
  }

  /** Supérieur ou égal à 0. */
  nonNegative(): NumberSchema {
    return this.#with({ code: 'NEGATIVE', message: 'Must be 0 or greater', test: (value) => value >= 0 })
  }

  /**
   * Accepte aussi un nombre écrit en chaîne ("42" → 42). À utiliser pour les paramètres
   * d'URL et les formulaires, qui n'envoient que des chaînes ; jamais nécessaire pour du JSON.
   */
  coerce(): NumberSchema {
    return new NumberSchema(this.#rules, true)
  }

  // Immuable : un nouveau schéma avec une règle de plus, le réglage coerce est conservé.
  #with(rule: Rule): NumberSchema {
    return new NumberSchema([...this.#rules, rule], this.#coerce)
  }
}
