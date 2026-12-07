import { BooleanSchema } from './boolean'
import { EnumSchema, type EnumValues } from './enum'
import { NumberSchema } from './number'
import type { Schema } from './schema'
import { StringSchema } from './string'

export { BooleanSchema } from './boolean'
export { EnumSchema, type EnumValues } from './enum'
export { NumberSchema } from './number'
export { DefaultSchema, OptionalSchema, Schema, ValidationError, type Issue, type ParseResult } from './schema'
export { StringSchema } from './string'

/** Point d'entrée du validateur : v.string(), v.number(), v.boolean(), v.enum([...])... */
export const v = {
  string: (): StringSchema => new StringSchema(),
  number: (): NumberSchema => new NumberSchema(),
  boolean: (): BooleanSchema => new BooleanSchema(),
  // `const` garde les valeurs exactes : ['user', 'admin'] donne le type 'user' | 'admin', pas string.
  enum: <const T extends EnumValues>(values: T): EnumSchema<T[number]> => new EnumSchema<T[number]>(values),
}

/** Type de la valeur validée par un schéma : `type Input = Infer<typeof schema>`. */
export type Infer<S extends Schema<unknown>> = S extends Schema<infer Output> ? Output : never
