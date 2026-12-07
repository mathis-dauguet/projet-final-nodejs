import type { Schema } from './schema'
import { StringSchema } from './string'

export { DefaultSchema, OptionalSchema, Schema, ValidationError, type Issue, type ParseResult } from './schema'
export { StringSchema } from './string'

/** Point d'entrée du validateur : v.string()... */
export const v = {
  string: (): StringSchema => new StringSchema(),
}

/** Type de la valeur validée par un schéma : `type Input = Infer<typeof schema>`. */
export type Infer<S extends Schema<unknown>> = S extends Schema<infer Output> ? Output : never
