import { describe, expect, expectTypeOf, it } from 'vitest'
import { type Infer, type Issue, type ParseResult, v } from '../src/validation/index'

// Les erreurs d'un résultat (liste vide s'il est valide), pour comparer facilement.
const issues = (result: ParseResult<unknown>): Issue[] => (result.ok ? [] : result.issues)
const codes = (result: ParseResult<unknown>): string[] => issues(result).map((issue) => issue.code)

describe('v.number', () => {
  it('accepts integers and decimals, negative and zero included', () => {
    for (const value of [0, 42, -7, 3.14, -0.5]) {
      expect(v.number().check(value, 'n')).toEqual({ ok: true, value })
    }
  })

  it('rejects a missing value', () => {
    expect(issues(v.number().check(undefined, 'n'))).toEqual([{ path: 'n', code: 'REQUIRED', message: 'Is required' }])
  })

  it('rejects other types, NaN and Infinity', () => {
    for (const value of [null, '42', true, [], {}, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(issues(v.number().check(value, 'n'))).toEqual([
        { path: 'n', code: 'INVALID_TYPE', message: 'Must be a number' },
      ])
    }
  })

  it('infers number', () => {
    const schema = v.number().int()
    expectTypeOf<Infer<typeof schema>>().toEqualTypeOf<number>()
  })
})

describe('int', () => {
  it('rejects decimals', () => {
    expect(v.number().int().check(3, 'n').ok).toBe(true)
    expect(issues(v.number().int().check(3.5, 'n'))).toEqual([
      { path: 'n', code: 'NOT_INTEGER', message: 'Must be an integer' },
    ])
  })
})

describe('min and max', () => {
  const schema = v.number().min(1).max(100)

  it('accepts values within the bounds, bounds included', () => {
    for (const value of [1, 50.5, 100]) expect(schema.check(value, 'n').ok).toBe(true)
  })

  it('rejects values outside the bounds', () => {
    expect(issues(schema.check(0, 'n'))).toEqual([{ path: 'n', code: 'TOO_SMALL', message: 'Must be at least 1' }])
    expect(issues(schema.check(101, 'n'))).toEqual([{ path: 'n', code: 'TOO_BIG', message: 'Must be at most 100' }])
  })
})

describe('sign', () => {
  it('positive excludes 0', () => {
    expect(v.number().positive().check(1, 'n').ok).toBe(true)
    expect(issues(v.number().positive().check(0, 'n'))).toEqual([
      { path: 'n', code: 'NOT_POSITIVE', message: 'Must be greater than 0' },
    ])
  })

  it('negative excludes 0', () => {
    expect(v.number().negative().check(-1, 'n').ok).toBe(true)
    expect(issues(v.number().negative().check(0, 'n'))).toEqual([
      { path: 'n', code: 'NOT_NEGATIVE', message: 'Must be less than 0' },
    ])
  })

  it('nonNegative includes 0', () => {
    expect(v.number().nonNegative().check(0, 'n').ok).toBe(true)
    expect(issues(v.number().nonNegative().check(-1, 'n'))).toEqual([
      { path: 'n', code: 'NEGATIVE', message: 'Must be 0 or greater' },
    ])
  })
})

describe('several rules', () => {
  it('reports every failing rule at once', () => {
    expect(codes(v.number().int().positive().min(10).check(-2.5, 'n'))).toEqual(['NOT_INTEGER', 'NOT_POSITIVE', 'TOO_SMALL'])
  })
})

describe('coerce', () => {
  const page = v.number().int().min(1).coerce()

  it('converts a numeric string, as sent by query parameters', () => {
    expect(page.check('2', 'page')).toEqual({ ok: true, value: 2 })
    expect(page.check(' 3 ', 'page')).toEqual({ ok: true, value: 3 })
  })

  it('still accepts a real number', () => {
    expect(page.check(4, 'page')).toEqual({ ok: true, value: 4 })
  })

  it('keeps the rules declared before coerce()', () => {
    expect(codes(page.check('0', 'page'))).toEqual(['TOO_SMALL'])
    expect(codes(page.check('1.5', 'page'))).toEqual(['NOT_INTEGER'])
  })

  it('keeps coerce for the rules declared after it', () => {
    expect(codes(v.number().coerce().max(10).check('11', 'n'))).toEqual(['TOO_BIG'])
  })

  it('rejects an empty or non-numeric string', () => {
    for (const value of ['', '   ', 'abc', '12abc', 'Infinity']) {
      expect(issues(page.check(value, 'page'))).toEqual([
        { path: 'page', code: 'INVALID_TYPE', message: 'Must be a number' },
      ])
    }
  })

  it('still reports a missing value as REQUIRED', () => {
    expect(codes(page.check(undefined, 'page'))).toEqual(['REQUIRED'])
  })

  it('leaves the original schema strict', () => {
    const strict = v.number()
    strict.coerce()
    expect(codes(strict.check('2', 'n'))).toEqual(['INVALID_TYPE'])
  })
})
