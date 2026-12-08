import { failure, issue, type Issue, type ParseResult, Schema, success, wrongType } from './schema'

/**
 * Une étape appliquée à la chaîne, dans l'ordre de déclaration :
 * une vérification (min, regex...) ou une transformation (trim).
 */
type Step =
  | { kind: 'check'; code: string; message: string; test: (value: string) => boolean }
  | { kind: 'transform'; apply: (value: string) => string }

// Volontairement simple : un "@", pas d'espace, et un point dans le domaine.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export class StringSchema extends Schema<string> {
  readonly #steps: readonly Step[]

  constructor(steps: readonly Step[] = []) {
    super()
    this.#steps = steps
  }

  check(value: unknown, path: string): ParseResult<string> {
    if (typeof value !== 'string') return wrongType(value, path, 'a string')

    let current = value
    const issues: Issue[] = []
    // Toutes les vérifications sont faites : le client reçoit toutes les erreurs d'un coup.
    for (const step of this.#steps) {
      if (step.kind === 'transform') current = step.apply(current)
      else if (!step.test(current)) issues.push(issue(path, step.code, step.message))
    }
    return issues.length === 0 ? success(current) : failure(issues)
  }

  /** Longueur minimale. */
  min(length: number): StringSchema {
    return this.#with({
      kind: 'check',
      code: 'TOO_SHORT',
      message: `Must be at least ${length} characters`,
      test: (value) => value.length >= length,
    })
  }

  /** Longueur maximale. */
  max(length: number): StringSchema {
    return this.#with({
      kind: 'check',
      code: 'TOO_LONG',
      message: `Must be at most ${length} characters`,
      test: (value) => value.length <= length,
    })
  }

  /** La chaîne doit correspondre à l'expression régulière. */
  regex(pattern: RegExp, message = 'Has an invalid format'): StringSchema {
    // Sans les drapeaux g et y, test() ne garde aucun état d'un appel à l'autre.
    const safe = new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''))
    return this.#with({ kind: 'check', code: 'PATTERN_MISMATCH', message, test: (value) => safe.test(value) })
  }

  /** Adresse e-mail. */
  email(): StringSchema {
    return this.#with({
      kind: 'check',
      code: 'INVALID_EMAIL',
      message: 'Must be a valid email address',
      test: (value) => EMAIL.test(value),
    })
  }

  /** Retire les espaces au début et à la fin, avant les vérifications déclarées après. */
  trim(): StringSchema {
    return this.#with({ kind: 'transform', apply: (value) => value.trim() })
  }

  // Immuable : un nouveau schéma avec une étape de plus, l'original ne change pas.
  #with(step: Step): StringSchema {
    return new StringSchema([...this.#steps, step])
  }
}
