import { describe, expect, expectTypeOf, it } from 'vitest'
import { type Infer, type Issue, type ParseResult, v } from '../src/validation/index'

// Les erreurs d'un résultat (liste vide s'il est valide), pour comparer facilement.
const issues = (result: ParseResult<unknown>): Issue[] => (result.ok ? [] : result.issues)

describe('v.string', () => {
  it('accepts a string, empty string included', () => {
    expect(v.string().check('hello', 'name')).toEqual({ ok: true, value: 'hello' })
    expect(v.string().check('', 'name')).toEqual({ ok: true, value: '' })
  })

  it('rejects a missing value and other types', () => {
    expect(issues(v.string().check(undefined, 'name'))).toEqual([
      { path: 'name', code: 'REQUIRED', message: 'Is required' },
    ])
    for (const value of [null, 42, true, [], {}]) {
      expect(issues(v.string().check(value, 'name'))).toEqual([
        { path: 'name', code: 'INVALID_TYPE', message: 'Must be a string' },
      ])
    }
  })

  it('infers string', () => {
    const schema = v.string()
    expectTypeOf<Infer<typeof schema>>().toEqualTypeOf<string>()
  })
})

describe('min and max', () => {
  const schema = v.string().min(2).max(4)

  it('accepts lengths within the bounds, bounds included', () => {
    expect(schema.check('ab', 'name').ok).toBe(true)
    expect(schema.check('abcd', 'name').ok).toBe(true)
  })

  it('rejects a string too short or too long', () => {
    expect(issues(schema.check('a', 'name'))).toEqual([
      { path: 'name', code: 'TOO_SHORT', message: 'Must be at least 2 characters' },
    ])
    expect(issues(schema.check('abcde', 'name'))).toEqual([
      { path: 'name', code: 'TOO_LONG', message: 'Must be at most 4 characters' },
    ])
  })
})

describe('regex', () => {
  it('rejects a string that does not match, with a default message', () => {
    const schema = v.string().regex(/^[a-z]+$/)
    expect(schema.check('abc', 'slug').ok).toBe(true)
    expect(issues(schema.check('ab1', 'slug'))).toEqual([
      { path: 'slug', code: 'PATTERN_MISMATCH', message: 'Has an invalid format' },
    ])
  })

  it('uses a custom message', () => {
    const schema = v.string().regex(/^\d+$/, 'Must contain only digits')
    expect(issues(schema.check('12a', 'code'))).toEqual([
      { path: 'code', code: 'PATTERN_MISMATCH', message: 'Must contain only digits' },
    ])
  })

  it('gives the same answer every time, even with the g flag', () => {
    const schema = v.string().regex(/^a/g)
    expect(schema.check('abc', 'x').ok).toBe(true)
    expect(schema.check('abc', 'x').ok).toBe(true)
  })
})

describe('email', () => {
  const schema = v.string().email()

  it('accepts ordinary addresses', () => {
    for (const email of ['ada@example.com', 'first.last+tag@mail.example.org']) {
      expect(schema.check(email, 'email').ok).toBe(true)
    }
  })

  it('rejects malformed addresses', () => {
    for (const email of ['', 'ada', 'ada@', '@example.com', 'ada@example', 'ada lovelace@example.com']) {
      expect(issues(schema.check(email, 'email'))).toEqual([
        { path: 'email', code: 'INVALID_EMAIL', message: 'Must be a valid email address' },
      ])
    }
  })
})

describe('trim', () => {
  it('removes surrounding spaces before the checks declared after it', () => {
    const schema = v.string().trim().min(2)
    expect(schema.check('  ab  ', 'name')).toEqual({ ok: true, value: 'ab' })
    expect(schema.check('  a  ', 'name').ok).toBe(false)
  })

  it('applies steps in declaration order', () => {
    const schema = v.string().min(4).trim()
    expect(schema.check(' ab ', 'name')).toEqual({ ok: true, value: 'ab' })
  })
})

describe('several rules', () => {
  it('reports every failing rule at once', () => {
    const schema = v.string().min(10).regex(/^\d+$/).email()
    expect(issues(schema.check('abc', 'x')).map((issue) => issue.code)).toEqual([
      'TOO_SHORT',
      'PATTERN_MISMATCH',
      'INVALID_EMAIL',
    ])
  })
})
