import { describe, expect, expectTypeOf, it } from 'vitest'
import { type Infer, type Issue, type ParseResult, v } from '../src/validation/index'

// Les erreurs d'un résultat (liste vide s'il est valide), pour comparer facilement.
const issues = (result: ParseResult<unknown>): Issue[] => (result.ok ? [] : result.issues)

describe('v.array', () => {
  const tags = v.array(v.string().min(2))

  it('accepts an array whose items are all valid, empty array included', () => {
    expect(tags.check(['paris', 'lyon'], 'tags')).toEqual({ ok: true, value: ['paris', 'lyon'] })
    expect(tags.check([], 'tags')).toEqual({ ok: true, value: [] })
  })

  it('rejects a missing value and other types', () => {
    expect(issues(tags.check(undefined, 'tags'))).toEqual([{ path: 'tags', code: 'REQUIRED', message: 'Is required' }])
    for (const value of [null, 'paris', 3, { 0: 'paris' }]) {
      expect(issues(tags.check(value, 'tags'))).toEqual([
        { path: 'tags', code: 'INVALID_TYPE', message: 'Must be an array' },
      ])
    }
  })

  it('reports each invalid item with its index in the path', () => {
    expect(issues(tags.check(['paris', 'x', 3], 'tags'))).toEqual([
      { path: 'tags.1', code: 'TOO_SHORT', message: 'Must be at least 2 characters' },
      { path: 'tags.2', code: 'INVALID_TYPE', message: 'Must be a string' },
    ])
  })

  it('uses the index alone as the path at the root', () => {
    expect(issues(v.array(v.number()).check([1, 'x'], ''))).toEqual([
      { path: '1', code: 'INVALID_TYPE', message: 'Must be a number' },
    ])
  })

  it('returns the transformed items', () => {
    expect(v.array(v.string().trim()).parse([' a ', 'b '])).toEqual(['a', 'b'])
  })

  it('infers an array of the item type', () => {
    expectTypeOf<Infer<typeof tags>>().toEqualTypeOf<string[]>()
    const levels = v.array(v.enum(['low', 'high']))
    expectTypeOf<Infer<typeof levels>>().toEqualTypeOf<('low' | 'high')[]>()
  })
})

describe('min and max', () => {
  const schema = v.array(v.number()).min(1).max(3)

  it('accepts a number of items within the bounds', () => {
    expect(schema.check([1], 'n').ok).toBe(true)
    expect(schema.check([1, 2, 3], 'n').ok).toBe(true)
  })

  it('rejects too few or too many items', () => {
    expect(issues(schema.check([], 'n'))).toEqual([
      { path: 'n', code: 'TOO_FEW_ITEMS', message: 'Must contain at least 1 items' },
    ])
    expect(issues(schema.check([1, 2, 3, 4], 'n'))).toEqual([
      { path: 'n', code: 'TOO_MANY_ITEMS', message: 'Must contain at most 3 items' },
    ])
  })

  it('reports the count and the invalid items together', () => {
    expect(issues(schema.check([1, 'x', 3, 4], 'n')).map((issue) => issue.path + ' ' + issue.code)).toEqual([
      'n TOO_MANY_ITEMS',
      'n.1 INVALID_TYPE',
    ])
  })

  it('leaves the original schema unchanged', () => {
    const base = v.array(v.number())
    base.min(2)
    expect(base.check([], 'n').ok).toBe(true)
  })
})
