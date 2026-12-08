import { describe, expect, it } from 'vitest'
import { quoteColumn, quoteName, quoteSelectable, QueryBuilderError } from '../src/database/identifier'

describe('QueryBuilderError', () => {
  it('is an Error with its own name', () => {
    const error = new QueryBuilderError('bad')
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('QueryBuilderError')
    expect(error.message).toBe('bad')
  })
})

describe('quoteName', () => {
  it('quotes a simple name', () => {
    expect(quoteName('journeys')).toBe('"journeys"')
    expect(quoteName('_private2')).toBe('"_private2"')
  })

  it('rejects anything that is not a simple name', () => {
    for (const name of ['', '1abc', 'journeys;', 'users"', 'a b', 'a.b', '"x"', 'users; DROP TABLE users; --', 'é']) {
      expect(() => quoteName(name)).toThrow(QueryBuilderError)
    }
  })
})

describe('quoteColumn', () => {
  it('quotes a column, prefixed or not by its table', () => {
    expect(quoteColumn('title')).toBe('"title"')
    expect(quoteColumn('journeys.title')).toBe('"journeys"."title"')
  })

  it('rejects more than one dot, an empty part and injected SQL', () => {
    for (const column of ['a.b.c', '.title', 'journeys.', 'title DESC', 'id; DROP TABLE users', '*', 'journeys.*']) {
      expect(() => quoteColumn(column)).toThrow(QueryBuilderError)
    }
  })
})

describe('quoteSelectable', () => {
  it('accepts * and table.* in addition to columns', () => {
    expect(quoteSelectable('*')).toBe('*')
    expect(quoteSelectable('journeys.*')).toBe('"journeys".*')
    expect(quoteSelectable('journeys.title')).toBe('"journeys"."title"')
  })

  it('rejects an invalid table before .*', () => {
    expect(() => quoteSelectable('bad name.*')).toThrow(QueryBuilderError)
    expect(() => quoteSelectable('a.b.*')).toThrow(QueryBuilderError)
  })
})
