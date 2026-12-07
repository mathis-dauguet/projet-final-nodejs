import { HttpError } from '../core/errors'

/** Une erreur sur un champ : où (chemin), quoi (code lisible par une machine), et un message. */
export interface Issue {
  path: string
  code: string
  message: string
}

/** Résultat d'une vérification : soit la valeur typée, soit la liste des erreurs. */
export type ParseResult<T> = { ok: true; value: T } | { ok: false; issues: Issue[] }

export const success = <T>(value: T): ParseResult<T> => ({ ok: true, value })

export const failure = <T>(issues: Issue[]): ParseResult<T> => ({ ok: false, issues })

export const issue = (path: string, code: string, message: string): Issue => ({ path, code, message })

/** Chemin d'un champ : "steps" + 0 → "steps.0". À la racine, le chemin est vide. */
export const joinPath = (parent: string, key: string | number): string =>
  parent === '' ? String(key) : `${parent}.${key}`

/**
 * Valeur absente (REQUIRED) ou du mauvais type (INVALID_TYPE).
 * Partagé par tous les types : chacun commence par vérifier le type de la valeur reçue.
 */
export const wrongType = <T>(value: unknown, path: string, expected: string): ParseResult<T> =>
  value === undefined
    ? failure([issue(path, 'REQUIRED', 'Is required')])
    : failure([issue(path, 'INVALID_TYPE', `Must be ${expected}`)])

/**
 * Erreur 422 levée par parse(). C'est une HttpError : le framework la transforme
 * en réponse au format d'erreur unique, avec la liste des erreurs dans `details`.
 */
export class ValidationError extends HttpError {
  readonly issues: Issue[]

  constructor(issues: Issue[]) {
    super(422, 'VALIDATION_ERROR', 'Request validation failed', issues)
    this.name = 'ValidationError'
    this.issues = issues
  }
}

/**
 * Base de tous les schémas. `Output` est le type de la valeur une fois validée :
 * c'est lui que `Infer<typeof schema>` retrouve.
 *
 * Les schémas sont immuables : chaque méthode (min, optional...) renvoie un
 * nouveau schéma, sans modifier celui sur lequel elle est appelée.
 */
export abstract class Schema<Output> {
  /**
   * Vérifie une valeur reçue de l'extérieur, sans lever d'erreur.
   * `path` situe la valeur dans l'objet validé ("" à la racine), pour les messages.
   */
  abstract check(value: unknown, path: string): ParseResult<Output>

  /** Renvoie la valeur validée et nettoyée, ou lève une ValidationError (422). */
  parse(input: unknown): Output {
    const result = this.check(input, '')
    if (!result.ok) throw new ValidationError(result.issues)
    return result.value
  }

  /** La valeur peut être absente (undefined). */
  optional(): OptionalSchema<Output> {
    return new OptionalSchema(this)
  }

  /** Si la valeur est absente, `value` la remplace. */
  default(value: Output): DefaultSchema<Output> {
    return new DefaultSchema(this, value)
  }

  /** La valeur peut être null (une colonne SQL sans valeur, par exemple). */
  nullable(): NullableSchema<Output> {
    return new NullableSchema(this)
  }
}

/** Type de la valeur validée par un schéma : `type Input = Infer<typeof schema>`. */
export type Infer<S extends Schema<unknown>> = S extends Schema<infer Output> ? Output : never

export class OptionalSchema<T> extends Schema<T | undefined> {
  readonly #inner: Schema<T>

  constructor(inner: Schema<T>) {
    super()
    this.#inner = inner
  }

  check(value: unknown, path: string): ParseResult<T | undefined> {
    return value === undefined ? success(undefined) : this.#inner.check(value, path)
  }
}

export class NullableSchema<T> extends Schema<T | null> {
  readonly #inner: Schema<T>

  constructor(inner: Schema<T>) {
    super()
    this.#inner = inner
  }

  check(value: unknown, path: string): ParseResult<T | null> {
    return value === null ? success(null) : this.#inner.check(value, path)
  }
}

export class DefaultSchema<T> extends Schema<T> {
  readonly #inner: Schema<T>
  readonly #fallback: T

  constructor(inner: Schema<T>, fallback: T) {
    super()
    this.#inner = inner
    this.#fallback = fallback
  }

  check(value: unknown, path: string): ParseResult<T> {
    // Une copie à chaque fois : un tableau ou un objet par défaut n'est jamais partagé entre deux requêtes.
    return value === undefined ? success(structuredClone(this.#fallback)) : this.#inner.check(value, path)
  }
}
