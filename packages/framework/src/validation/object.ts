import { failure, type Infer, type Issue, joinPath, type ParseResult, Schema, success, wrongType } from './schema'

/** La description d'un objet : un schéma par clé. */
export type Shape = Record<string, Schema<unknown>>

/** Les clés dont la valeur peut manquer (`.optional()`, quel que soit l'ordre avec `.nullable()`). */
type OptionalKeys<S extends Shape> = { [K in keyof S]: undefined extends Infer<S[K]> ? K : never }[keyof S]

/** Aplatit une intersection `{ a } & { b }` en `{ a, b }`, pour un type lisible dans l'éditeur. */
type Simplify<T> = { [K in keyof T]: T[K] } & {}

/**
 * Le type de l'objet validé : les clés obligatoires, puis les clés `.optional()`
 * marquées `?`. Les clés avec `.default()` sont obligatoires : elles ont toujours une valeur.
 */
export type ObjectOutput<S extends Shape> = Simplify<
  { [K in Exclude<keyof S, OptionalKeys<S>>]: Infer<S[K]> } & { [K in OptionalKeys<S>]?: Infer<S[K]> }
>

const isRecord = (value: unknown): value is object => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Un objet dont chaque clé a son schéma. Les clés non déclarées sont retirées :
 * un client ne peut pas glisser un champ imprévu (un rôle, un identifiant...).
 */
export class ObjectSchema<S extends Shape> extends Schema<ObjectOutput<S>> {
  readonly #shape: S

  constructor(shape: S) {
    super()
    this.#shape = shape
  }

  check(value: unknown, path: string): ParseResult<ObjectOutput<S>> {
    if (!isRecord(value)) return wrongType(value, path, 'an object')

    // Copie des seules propriétés propres de l'objet reçu : rien n'est lu dans son prototype.
    const input: Record<string, unknown> = { ...value }
    const output: Record<string, unknown> = {}
    const issues: Issue[] = []
    // On ne parcourt que les clés déclarées : les autres ne sont jamais copiées.
    for (const [key, schema] of Object.entries(this.#shape)) {
      const received = Object.hasOwn(input, key) ? input[key] : undefined
      const result = schema.check(received, joinPath(path, key))
      if (!result.ok) issues.push(...result.issues)
      // Une clé facultative absente reste absente, au lieu de valoir undefined.
      else if (result.value !== undefined) output[key] = result.value
    }
    if (issues.length > 0) return failure(issues)
    // Seule conversion de type du validateur : TypeScript ne peut pas suivre une boucle
    // sur les clés, mais chaque clé de `output` vient d'être validée par son propre schéma.
    return success(output as ObjectOutput<S>)
  }
}
