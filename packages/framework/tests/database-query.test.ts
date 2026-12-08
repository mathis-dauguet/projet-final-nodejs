import { describe, expect, it } from 'vitest'
import { checkOperator, type ComparisonOperator } from '../src/database/condition'
import { QueryBuilderError } from '../src/database/identifier'
import { type Direction, Query } from '../src/database/query'

const journeys = () => Query.table('journeys')

describe('select', () => {
  it('selects every column by default', () => {
    expect(journeys().toSQL()).toEqual({ text: 'SELECT * FROM "journeys"', values: [] })
  })

  it('selects columns, table.* and aliases, accumulated over calls', () => {
    const query = journeys().select('id', 'journeys.title').select({ authorId: 'author_id' }, 'users.*')
    expect(query.toSQL().text).toBe(
      'SELECT "id", "journeys"."title", "author_id" AS "authorId", "users".* FROM "journeys"',
    )
  })

  it('rejects an invalid table name', () => {
    expect(() => Query.table('journeys; DROP TABLE users')).toThrow(QueryBuilderError)
  })
})

describe('where', () => {
  it('binds every value as a parameter, in order', () => {
    const query = journeys().where('visibility', '=', 'public').where('author_id', '<>', 3).where('id', '>=', 10)
    expect(query.toSQL()).toEqual({
      text: 'SELECT * FROM "journeys" WHERE "visibility" = $1 AND "author_id" <> $2 AND "id" >= $3',
      values: ['public', 3, 10],
    })
  })

  it('writes LIKE and ILIKE in upper case', () => {
    expect(journeys().where('title', 'ilike', '%lyon%').toSQL().text).toBe(
      'SELECT * FROM "journeys" WHERE "title" ILIKE $1',
    )
  })

  it('accepts every allowed operator', () => {
    const operators: ComparisonOperator[] = ['=', '<>', '<', '<=', '>', '>=', 'like', 'ilike']
    for (const operator of operators) expect(() => journeys().where('id', operator, 1)).not.toThrow()
  })

  it('accepts booleans and dates as values', () => {
    const date = new Date('2026-01-01T00:00:00Z')
    expect(journeys().where('created_at', '<', date).where('published', '=', true).toSQL().values).toEqual([date, true])
  })

  it('refuses to compare with null', () => {
    // Le type interdit null : JSON.parse le fait passer, comme le ferait un appelant en JavaScript.
    const nothing: unknown = JSON.parse('null')
    expect(() => journeys().where('cover_path', '=', nothing as string)).toThrow(QueryBuilderError)
  })
})

describe('whereIn, whereNull, whereNotNull', () => {
  it('binds each value of the list', () => {
    expect(journeys().whereIn('id', [1, 2, 3]).toSQL()).toEqual({
      text: 'SELECT * FROM "journeys" WHERE "id" IN ($1, $2, $3)',
      values: [1, 2, 3],
    })
  })

  it('matches no row for an empty list', () => {
    expect(journeys().whereIn('id', []).toSQL()).toEqual({ text: 'SELECT * FROM "journeys" WHERE FALSE', values: [] })
  })

  it('does not share the list given by the caller', () => {
    const ids = [1]
    const query = journeys().whereIn('id', ids)
    ids.push(2)
    expect(query.toSQL().values).toEqual([1])
  })

  it('tests NULL without any value', () => {
    expect(journeys().whereNull('deleted_at').whereNotNull('cover_path').toSQL()).toEqual({
      text: 'SELECT * FROM "journeys" WHERE "deleted_at" IS NULL AND "cover_path" IS NOT NULL',
      values: [],
    })
  })
})

describe('orderBy, limit, offset', () => {
  it('sorts ascending by default, and pages with bound values', () => {
    const query = journeys().orderBy('title').orderBy('created_at', 'desc').limit(20).offset(40)
    expect(query.toSQL()).toEqual({
      text: 'SELECT * FROM "journeys" ORDER BY "title" ASC, "created_at" DESC LIMIT $1 OFFSET $2',
      values: [20, 40],
    })
  })

  it('numbers limit and offset after the WHERE values', () => {
    expect(journeys().where('visibility', '=', 'public').limit(10).toSQL()).toEqual({
      text: 'SELECT * FROM "journeys" WHERE "visibility" = $1 LIMIT $2',
      values: ['public', 10],
    })
  })

  it('accepts 0 as limit and offset', () => {
    expect(journeys().limit(0).offset(0).toSQL().values).toEqual([0, 0])
  })

  it('rejects a negative, decimal or non-finite count', () => {
    for (const count of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => journeys().limit(count)).toThrow(QueryBuilderError)
      expect(() => journeys().offset(count)).toThrow(QueryBuilderError)
    }
  })
})

describe('injection', () => {
  it('never puts a value in the SQL text', () => {
    const attack = "x' OR '1'='1'; DROP TABLE users; --"
    const { text, values } = journeys().where('title', '=', attack).toSQL()
    expect(text).toBe('SELECT * FROM "journeys" WHERE "title" = $1')
    expect(text).not.toContain('DROP')
    expect(values).toEqual([attack])
  })

  it('rejects an injected column, alias or table name', () => {
    expect(() => journeys().where('id = 1 OR 1=1 --', '=', 1)).toThrow(QueryBuilderError)
    expect(() => journeys().select('password_hash FROM users --')).toThrow(QueryBuilderError)
    expect(() => journeys().select({ 'x" FROM users --': 'id' })).toThrow(QueryBuilderError)
    expect(() => journeys().orderBy('created_at; DROP TABLE users')).toThrow(QueryBuilderError)
  })

  it('rejects an injected operator or sort direction', () => {
    expect(() => journeys().where('id', '= 1 OR 1 =' as ComparisonOperator, 1)).toThrow(QueryBuilderError)
    expect(() => journeys().orderBy('id', 'desc; DROP TABLE users' as Direction)).toThrow(QueryBuilderError)
  })
})

describe('checkOperator', () => {
  it('returns the operator in upper case', () => {
    expect(checkOperator('like')).toBe('LIKE')
    expect(checkOperator('<=')).toBe('<=')
  })
})

describe('immutability', () => {
  it('lets several queries share the same base', () => {
    const base = journeys().where('visibility', '=', 'public')
    const page = base.orderBy('created_at', 'desc').limit(20)
    expect(base.toSQL()).toEqual({ text: 'SELECT * FROM "journeys" WHERE "visibility" = $1', values: ['public'] })
    expect(page.toSQL().values).toEqual(['public', 20])
  })
})
