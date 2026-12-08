import { describe, expect, expectTypeOf, it } from 'vitest'
import { type Infer, type Issue, type ParseResult, v } from '../src/validation/index'

// Les erreurs d'un résultat (liste vide s'il est valide), pour comparer facilement.
const issues = (result: ParseResult<unknown>): Issue[] => (result.ok ? [] : result.issues)

describe('v.boolean', () => {
  it('accepts true and false', () => {
    expect(v.boolean().check(true, 'b')).toEqual({ ok: true, value: true })
    expect(v.boolean().check(false, 'b')).toEqual({ ok: true, value: false })
  })

  it('rejects a missing value', () => {
    expect(issues(v.boolean().check(undefined, 'b'))).toEqual([{ path: 'b', code: 'REQUIRED', message: 'Is required' }])
  })

  it('rejects truthy and falsy values that are not booleans', () => {
    for (const value of [null, 0, 1, 'true', 'false', '', []]) {
      expect(issues(v.boolean().check(value, 'b'))).toEqual([
        { path: 'b', code: 'INVALID_TYPE', message: 'Must be a boolean' },
      ])
    }
  })

  it('infers boolean', () => {
    const schema = v.boolean()
    expectTypeOf<Infer<typeof schema>>().toEqualTypeOf<boolean>()
  })
})

describe('v.enum', () => {
  const visibility = v.enum(['private', 'public'])

  it('accepts one of the allowed values', () => {
    expect(visibility.check('private', 'visibility')).toEqual({ ok: true, value: 'private' })
    expect(visibility.check('public', 'visibility')).toEqual({ ok: true, value: 'public' })
  })

  it('rejects a missing value', () => {
    expect(issues(visibility.check(undefined, 'visibility'))).toEqual([
      { path: 'visibility', code: 'REQUIRED', message: 'Is required' },
    ])
  })

  it('rejects any other value, listing the allowed ones', () => {
    for (const value of ['secret', 'PUBLIC', '', null, 1, true]) {
      expect(issues(visibility.check(value, 'visibility'))).toEqual([
        { path: 'visibility', code: 'NOT_ALLOWED', message: 'Must be one of: private, public' },
      ])
    }
  })

  it('infers the union of the allowed values', () => {
    expectTypeOf<Infer<typeof visibility>>().toEqualTypeOf<'private' | 'public'>()
  })

  it('works with default()', () => {
    const role = v.enum(['user', 'admin']).default('user')
    expect(role.parse(undefined)).toBe('user')
    expect(role.parse('admin')).toBe('admin')
    expectTypeOf<Infer<typeof role>>().toEqualTypeOf<'user' | 'admin'>()
  })
})
