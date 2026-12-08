import { describe, expect, expectTypeOf, it } from 'vitest'
import { errorToResponse, HttpError } from '../src/core/errors'
import { type Infer, v, ValidationError } from '../src/validation/index'
import { joinPath, type ParseResult, Schema, success, wrongType } from '../src/validation/schema'

// Schéma de test qui accepte n'importe quel tableau de chaînes, pour vérifier les valeurs par défaut.
class ListSchema extends Schema<string[]> {
  check(value: unknown, path: string): ParseResult<string[]> {
    return Array.isArray(value) ? success(value.map(String)) : wrongType(value, path, 'a list')
  }
}

describe('ValidationError', () => {
  it('is a 422 HttpError carrying the issues', () => {
    const issues = [{ path: 'email', code: 'REQUIRED', message: 'Is required' }]
    const error = new ValidationError(issues)
    expect(error).toBeInstanceOf(HttpError)
    expect(error.name).toBe('ValidationError')
    expect(error.status).toBe(422)
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.issues).toEqual(issues)
    expect(error.details).toEqual(issues)
  })

  it('becomes a response in the unique error format', () => {
    const issues = [{ path: 'email', code: 'REQUIRED', message: 'Is required' }]
    expect(errorToResponse(new ValidationError(issues), true)).toEqual({
      status: 422,
      headers: {},
      body: { error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: issues } },
      format: 'json',
    })
  })
})

describe('joinPath', () => {
  it('builds dotted paths, empty at the root', () => {
    expect(joinPath('', 'email')).toBe('email')
    expect(joinPath('steps', 0)).toBe('steps.0')
    expect(joinPath('steps.0', 'title')).toBe('steps.0.title')
  })
})

describe('wrongType', () => {
  it('reports a missing value as REQUIRED', () => {
    expect(wrongType(undefined, 'email', 'a string')).toEqual({
      ok: false,
      issues: [{ path: 'email', code: 'REQUIRED', message: 'Is required' }],
    })
  })

  it('reports any other value, null included, as INVALID_TYPE', () => {
    expect(wrongType(null, 'email', 'a string')).toEqual({
      ok: false,
      issues: [{ path: 'email', code: 'INVALID_TYPE', message: 'Must be a string' }],
    })
  })
})

describe('parse', () => {
  it('returns the validated value', () => {
    expect(v.string().parse('hello')).toBe('hello')
  })

  it('throws a ValidationError listing the issues, at the root path', () => {
    expect(() => v.string().parse(42)).toThrow(ValidationError)
    try {
      v.string().min(5).max(2).parse('abc')
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError)
      expect((error as ValidationError).issues).toEqual([
        { path: '', code: 'TOO_SHORT', message: 'Must be at least 5 characters' },
        { path: '', code: 'TOO_LONG', message: 'Must be at most 2 characters' },
      ])
    }
    expect.assertions(3)
  })
})

describe('optional', () => {
  const schema = v.string().min(2).optional()

  it('accepts a missing value', () => {
    expect(schema.check(undefined, 'name')).toEqual({ ok: true, value: undefined })
  })

  it('still validates a present value', () => {
    expect(schema.check('ab', 'name')).toEqual({ ok: true, value: 'ab' })
    expect(schema.check('a', 'name')).toEqual({
      ok: false,
      issues: [{ path: 'name', code: 'TOO_SHORT', message: 'Must be at least 2 characters' }],
    })
  })

  it('does not accept null', () => {
    expect(schema.check(null, 'name').ok).toBe(false)
  })

  it('infers T | undefined', () => {
    expectTypeOf<Infer<typeof schema>>().toEqualTypeOf<string | undefined>()
  })
})

describe('default', () => {
  it('replaces a missing value', () => {
    expect(v.string().default('user').parse(undefined)).toBe('user')
  })

  it('still validates a present value', () => {
    const schema = v.string().min(3).default('user')
    expect(schema.parse('admin')).toBe('admin')
    expect(() => schema.parse('ab')).toThrow(ValidationError)
  })

  it('never shares a default object between two parses', () => {
    const schema = new ListSchema().default(['a'])
    const first = schema.parse(undefined)
    first.push('mutated')
    expect(schema.parse(undefined)).toEqual(['a'])
  })

  it('infers T, without undefined', () => {
    const schema = v.string().default('user')
    expectTypeOf<Infer<typeof schema>>().toEqualTypeOf<string>()
  })
})

describe('immutability', () => {
  it('leaves the original schema unchanged', () => {
    const base = v.string()
    base.min(5)
    base.optional()
    expect(base.parse('ab')).toBe('ab')
    expect(() => base.parse(undefined)).toThrow(ValidationError)
  })
})

describe('nullable', () => {
  const schema = v.string().min(2).nullable()

  it('accepts null', () => {
    expect(schema.check(null, 'bio')).toEqual({ ok: true, value: null })
  })

  it('still validates any other value, undefined included', () => {
    expect(schema.check('ab', 'bio')).toEqual({ ok: true, value: 'ab' })
    expect(schema.check('a', 'bio').ok).toBe(false)
    expect(schema.check(undefined, 'bio')).toEqual({
      ok: false,
      issues: [{ path: 'bio', code: 'REQUIRED', message: 'Is required' }],
    })
  })

  it('infers T | null', () => {
    expectTypeOf<Infer<typeof schema>>().toEqualTypeOf<string | null>()
  })

  it('combines with optional in any order', () => {
    const first = v.string().nullable().optional()
    const second = v.string().optional().nullable()
    for (const combined of [first, second]) {
      expect(combined.parse(null)).toBeNull()
      expect(combined.parse(undefined)).toBeUndefined()
    }
    expectTypeOf<Infer<typeof first>>().toEqualTypeOf<string | null | undefined>()
    expectTypeOf<Infer<typeof second>>().toEqualTypeOf<string | undefined | null>()
  })
})
