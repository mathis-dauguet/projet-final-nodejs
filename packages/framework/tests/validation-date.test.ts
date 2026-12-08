import { describe, expect, expectTypeOf, it } from 'vitest'
import { type Infer, type Issue, type ParseResult, v } from '../src/validation/index'

// Les erreurs d'un résultat (liste vide s'il est valide), pour comparer facilement.
const issues = (result: ParseResult<unknown>): Issue[] => (result.ok ? [] : result.issues)
const invalid = [{ path: 'd', code: 'INVALID_TYPE', message: 'Must be a valid date' }]

describe('v.date', () => {
  it('accepts a valid Date, as returned by PostgreSQL', () => {
    const date = new Date('2026-12-07T10:00:00Z')
    expect(v.date().parse(date)).toEqual(date)
  })

  it('returns a copy of the received date', () => {
    const date = new Date('2026-12-07T10:00:00Z')
    const result = v.date().parse(date)
    result.setFullYear(2000)
    expect(date.getUTCFullYear()).toBe(2026)
  })

  it('rejects a missing value', () => {
    expect(issues(v.date().check(undefined, 'd'))).toEqual([{ path: 'd', code: 'REQUIRED', message: 'Is required' }])
  })

  it('rejects an invalid Date and other types, strings included', () => {
    for (const value of [new Date('nope'), '2026-12-07', 1_765_000_000_000, null, {}]) {
      expect(issues(v.date().check(value, 'd'))).toEqual(invalid)
    }
  })

  it('infers Date', () => {
    const schema = v.date()
    expectTypeOf<Infer<typeof schema>>().toEqualTypeOf<Date>()
  })
})

describe('coerce', () => {
  const schema = v.date().coerce()

  it('accepts an ISO date or date-time string', () => {
    expect(schema.parse('2026-12-07')).toEqual(new Date('2026-12-07T00:00:00Z'))
    expect(schema.parse('2026-12-07T10:30:00Z')).toEqual(new Date('2026-12-07T10:30:00Z'))
  })

  it('still accepts a Date', () => {
    const date = new Date('2026-12-07T10:00:00Z')
    expect(schema.parse(date)).toEqual(date)
  })

  it('rejects an empty or invalid string', () => {
    for (const value of ['', '   ', 'tomorrow', '2026-13-45']) {
      expect(issues(schema.check(value, 'd'))).toEqual(invalid)
    }
  })

  it('leaves the original schema strict', () => {
    const strict = v.date()
    strict.coerce()
    expect(issues(strict.check('2026-12-07', 'd'))).toEqual(invalid)
  })
})
