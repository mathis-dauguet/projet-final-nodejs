import { type ParseResult, Schema, success, wrongType } from './schema'

export class BooleanSchema extends Schema<boolean> {
  check(value: unknown, path: string): ParseResult<boolean> {
    return typeof value === 'boolean' ? success(value) : wrongType(value, path, 'a boolean')
  }
}
