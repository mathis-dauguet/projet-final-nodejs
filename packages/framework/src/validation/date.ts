import { type ParseResult, Schema, success, wrongType } from './schema'

const isValidDate = (value: unknown): value is Date => value instanceof Date && !Number.isNaN(value.getTime())

/**
 * Une date. PostgreSQL renvoie les colonnes TIMESTAMPTZ et DATE en objets Date ;
 * avec coerce(), une date écrite en chaîne ("2026-12-07") est acceptée aussi.
 */
export class DateSchema extends Schema<Date> {
  readonly #coerce: boolean

  constructor(coerce = false) {
    super()
    this.#coerce = coerce
  }

  check(value: unknown, path: string): ParseResult<Date> {
    const input = this.#coerce && typeof value === 'string' && value.trim() !== '' ? new Date(value) : value
    // Une copie : modifier la date renvoyée ne modifie pas celle reçue.
    return isValidDate(input) ? success(new Date(input.getTime())) : wrongType(value, path, 'a valid date')
  }

  /** Accepte aussi une date écrite en chaîne, au format ISO ("2026-12-07" ou "2026-12-07T10:00:00Z"). */
  coerce(): DateSchema {
    return new DateSchema(true)
  }
}
