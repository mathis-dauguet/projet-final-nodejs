import { describe, expect, expectTypeOf, it } from 'vitest'
import { type Infer, type Issue, type ParseResult, v, ValidationError } from '../src/validation/index'

// Les erreurs d'un résultat (liste vide s'il est valide), pour comparer facilement.
const issues = (result: ParseResult<unknown>): Issue[] => (result.ok ? [] : result.issues)
const paths = (result: ParseResult<unknown>): string[] => issues(result).map((issue) => `${issue.path} ${issue.code}`)

// Un exemple proche du métier : un carnet et ses étapes.
const journey = v.object({
  title: v.string().trim().min(3).max(200),
  summary: v.string().max(2000).default(''),
  visibility: v.enum(['private', 'public']).default('private'),
  coverPath: v.string().optional(),
  steps: v.array(
    v.object({
      title: v.string().min(3),
      position: v.number().int().nonNegative(),
    }),
  ),
})

describe('v.object', () => {
  it('returns the validated and transformed object, defaults applied', () => {
    expect(journey.parse({ title: '  Road trip  ', steps: [{ title: 'Lyon', position: 0 }] })).toEqual({
      title: 'Road trip',
      summary: '',
      visibility: 'private',
      steps: [{ title: 'Lyon', position: 0 }],
    })
  })

  it('rejects a missing value and other types, arrays and null included', () => {
    expect(issues(journey.check(undefined, ''))).toEqual([{ path: '', code: 'REQUIRED', message: 'Is required' }])
    for (const value of [null, [], 'journey', 3]) {
      expect(issues(journey.check(value, ''))).toEqual([
        { path: '', code: 'INVALID_TYPE', message: 'Must be an object' },
      ])
    }
  })

  it('reports every invalid field at once, with full paths', () => {
    const result = journey.check(
      { title: 'ab', visibility: 'secret', steps: [{ title: 'Lyon', position: 0 }, { title: 'x', position: -1 }] },
      '',
    )
    expect(paths(result)).toEqual([
      'title TOO_SHORT',
      'visibility NOT_ALLOWED',
      'steps.1.title TOO_SHORT',
      'steps.1.position NEGATIVE',
    ])
  })

  it('reports a missing required field', () => {
    expect(paths(journey.check({ steps: [] }, ''))).toEqual(['title REQUIRED'])
  })

  it('prefixes paths when the object is itself nested', () => {
    const wrapper = v.object({ data: v.object({ id: v.number() }) })
    expect(paths(wrapper.check({ data: { id: 'x' } }, ''))).toEqual(['data.id INVALID_TYPE'])
  })

  it('throws a 422 ValidationError from parse()', () => {
    expect(() => journey.parse({ title: 'ab', steps: [] })).toThrow(ValidationError)
  })
})

describe('unknown keys', () => {
  const register = v.object({ email: v.string().email(), password: v.string().min(12) })

  it('removes keys that are not declared, such as an injected role', () => {
    const body = { email: 'ada@example.com', password: 'correct horse battery', role: 'admin', id: 1 }
    expect(register.parse(body)).toEqual({ email: 'ada@example.com', password: 'correct horse battery' })
  })

  it('never reads a declared key from the prototype', () => {
    const schema = v.object({ toString: v.string().optional() })
    expect(schema.parse({})).toEqual({})
  })

  it('ignores a __proto__ key sent in JSON', () => {
    const body: unknown = JSON.parse('{"email":"ada@example.com","password":"correct horse battery","__proto__":{"isAdmin":true}}')
    const result = register.parse(body)
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype)
    expect(Object.keys(result)).toEqual(['email', 'password'])
    expect(({} as { isAdmin?: boolean }).isAdmin).toBeUndefined()
  })

  it('does not modify the received object', () => {
    const body = { email: 'ada@example.com', password: 'correct horse battery', role: 'admin' }
    register.parse(body)
    expect(body.role).toBe('admin')
  })
})

describe('optional and default keys', () => {
  const profile = v.object({
    displayName: v.string(),
    bio: v.string().optional(),
    locale: v.enum(['fr', 'en']).default('fr'),
  })

  it('leaves an absent optional key absent, instead of setting it to undefined', () => {
    const result = profile.parse({ displayName: 'Ada' })
    expect(result).toEqual({ displayName: 'Ada', locale: 'fr' })
    expect(Object.hasOwn(result, 'bio')).toBe(false)
  })

  it('keeps a present optional key', () => {
    expect(profile.parse({ displayName: 'Ada', bio: 'Hi', locale: 'en' })).toEqual({
      displayName: 'Ada',
      bio: 'Hi',
      locale: 'en',
    })
  })
})

describe('type inference', () => {
  it('infers required, optional and defaulted keys', () => {
    expectTypeOf<Infer<typeof journey>>().toEqualTypeOf<{
      title: string
      summary: string
      visibility: 'private' | 'public'
      steps: { title: string; position: number }[]
      coverPath?: string | undefined
    }>()
  })

  it('gives the controller a typed value, without any cast', () => {
    const input = journey.parse({ title: 'Road trip', steps: [] })
    expectTypeOf(input.title).toEqualTypeOf<string>()
    expectTypeOf(input.visibility).toEqualTypeOf<'private' | 'public'>()
    expectTypeOf(input.coverPath).toEqualTypeOf<string | undefined>()
  })
})
