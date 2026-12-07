import { ArraySchema } from './array'
import { BooleanSchema } from './boolean'
import { DateSchema } from './date'
import { EnumSchema, type EnumValues } from './enum'
import { NumberSchema } from './number'
import { ObjectSchema, type Shape } from './object'
import type { Schema } from './schema'
import { StringSchema } from './string'

export { ArraySchema } from './array'
export { BooleanSchema } from './boolean'
export { DateSchema } from './date'
export { EnumSchema, type EnumValues } from './enum'
export { NumberSchema } from './number'
export { ObjectSchema, type ObjectOutput, type Shape } from './object'
export {
  DefaultSchema,
  NullableSchema,
  OptionalSchema,
  Schema,
  ValidationError,
  type Infer,
  type Issue,
  type ParseResult,
} from './schema'
export { StringSchema } from './string'

/** Point d'entrée du validateur : v.string(), v.number(), v.date(), v.object({...})... */
export const v = {
  string: (): StringSchema => new StringSchema(),
  number: (): NumberSchema => new NumberSchema(),
  boolean: (): BooleanSchema => new BooleanSchema(),
  date: (): DateSchema => new DateSchema(),
  // `const` garde les valeurs exactes : ['user', 'admin'] donne le type 'user' | 'admin', pas string.
  enum: <const T extends EnumValues>(values: T): EnumSchema<T[number]> => new EnumSchema<T[number]>(values),
  array: <T>(item: Schema<T>): ArraySchema<T> => new ArraySchema(item),
  object: <S extends Shape>(shape: S): ObjectSchema<S> => new ObjectSchema(shape),
}
