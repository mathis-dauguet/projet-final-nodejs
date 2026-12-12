import { describe, expect, it } from 'vitest'
import { type AggregateFunction, aggregateExpression } from '../src/database/aggregate'
import { checkLanguage, type ComparisonOperator, type SearchLanguage } from '../src/database/condition'
import { QueryBuilderError } from '../src/database/identifier'
import { Query } from '../src/database/query'

const journeys = () => Query.table('journeys')

describe('join and leftJoin', () => {
  it('adds an IS NULL condition to the join itself with whereNull', () => {
    const query = journeys().leftJoin('comments', 'comments.journey_id', '=', 'journeys.id', {
      whereNull: 'comments.deleted_at',
    })
    expect(query.toSQL().text).toBe(
      'SELECT * FROM "journeys" LEFT JOIN "comments" ON "comments"."journey_id" = "journeys"."id"' +
        ' AND "comments"."deleted_at" IS NULL',
    )
  })

  it('builds inner and left joins between two columns, without any value', () => {
    const query = journeys()
      .join('users', 'users.id', '=', 'journeys.author_id')
      .leftJoin('steps', 'steps.journey_id', '=', 'journeys.id')
    expect(query.toSQL()).toEqual({
      text:
        'SELECT * FROM "journeys" INNER JOIN "users" ON "users"."id" = "journeys"."author_id"' +
        ' LEFT JOIN "steps" ON "steps"."journey_id" = "journeys"."id"',
      values: [],
    })
  })

  it('rejects an injected table, column or operator', () => {
    expect(() => journeys().join('users u', 'users.id', '=', 'journeys.author_id')).toThrow(QueryBuilderError)
    expect(() => journeys().join('users', 'users.id OR 1=1', '=', 'journeys.author_id')).toThrow(QueryBuilderError)
    expect(() => journeys().leftJoin('users', 'users.id', '; DROP' as ComparisonOperator, 'journeys.id')).toThrow(
      QueryBuilderError,
    )
  })
})

describe('aggregateExpression', () => {
  it('casts counts and sums to JavaScript numbers', () => {
    expect(aggregateExpression('count', '*')).toBe('COUNT(*)::integer')
    expect(aggregateExpression('count', 'steps.id')).toBe('COUNT("steps"."id")::integer')
    expect(aggregateExpression('countDistinct', 'steps.id')).toBe('COUNT(DISTINCT "steps"."id")::integer')
    expect(aggregateExpression('sum', 'price')).toBe('SUM("price")::double precision')
    expect(aggregateExpression('avg', 'price')).toBe('AVG("price")::double precision')
  })

  it('keeps min and max in the column type', () => {
    expect(aggregateExpression('min', 'created_at')).toBe('MIN("created_at")')
    expect(aggregateExpression('max', 'created_at')).toBe('MAX("created_at")')
  })

  it('only accepts * for count', () => {
    for (const fn of ['countDistinct', 'sum', 'avg', 'min', 'max'] as const) {
      expect(() => aggregateExpression(fn, '*')).toThrow(QueryBuilderError)
    }
  })

  it('rejects an unknown function or an injected column', () => {
    expect(() => aggregateExpression('drop' as AggregateFunction, 'id')).toThrow(QueryBuilderError)
    expect(() => aggregateExpression('count', 'id) FROM users --')).toThrow(QueryBuilderError)
  })
})

describe('aggregate, groupBy and having', () => {
  it('adds aggregates to the selection, groups and filters on them', () => {
    const query = Query.table('steps')
      .select('journey_id')
      .aggregate('count', '*', 'stepsCount')
      .groupBy('journey_id')
      .having('count', '*', '>=', 3)
    expect(query.toSQL()).toEqual({
      text:
        'SELECT "journey_id", COUNT(*)::integer AS "stepsCount" FROM "steps"' +
        ' GROUP BY "journey_id" HAVING COUNT(*)::integer >= $1',
      values: [3],
    })
  })

  it('combines several having conditions with AND', () => {
    const query = Query.table('steps').groupBy('journey_id').having('count', '*', '>', 1).having('max', 'position', '<', 10)
    expect(query.toSQL().text).toBe(
      'SELECT * FROM "steps" GROUP BY "journey_id" HAVING COUNT(*)::integer > $1 AND MAX("position") < $2',
    )
  })

  it('rejects an injected alias or group column', () => {
    expect(() => journeys().aggregate('count', '*', 'n" FROM users --')).toThrow(QueryBuilderError)
    expect(() => journeys().groupBy('id; DROP TABLE users')).toThrow(QueryBuilderError)
  })
})

describe('whereSearch', () => {
  it('builds the same expression as the search index, with the term bound', () => {
    expect(journeys().whereSearch(['title', 'summary'], 'road trip').toSQL()).toEqual({
      text:
        "SELECT * FROM \"journeys\" WHERE to_tsvector('french', \"title\" || ' ' || \"summary\")" +
        " @@ plainto_tsquery('french', $1)",
      values: ['road trip'],
    })
  })

  it('accepts another allowed language and a single column', () => {
    expect(journeys().whereSearch(['title'], 'trip', 'english').toSQL().text).toBe(
      "SELECT * FROM \"journeys\" WHERE to_tsvector('english', \"title\") @@ plainto_tsquery('english', $1)",
    )
  })

  it('never puts the search term in the SQL text', () => {
    const attack = "') OR 1=1; DROP TABLE users; --"
    const { text, values } = journeys().whereSearch(['title'], attack).toSQL()
    expect(text).not.toContain('DROP')
    expect(values).toEqual([attack])
  })

  it('rejects no column, an injected column or an unknown language', () => {
    expect(() => journeys().whereSearch([], 'x')).toThrow(QueryBuilderError)
    expect(() => journeys().whereSearch(['title || password_hash'], 'x')).toThrow(QueryBuilderError)
    expect(() => journeys().whereSearch(['title'], 'x', "french', 'x" as SearchLanguage)).toThrow(QueryBuilderError)
  })

  it('checkLanguage returns an allowed language unchanged', () => {
    expect(checkLanguage('simple')).toBe('simple')
  })
})

describe('the journeys list of the subject', () => {
  it('assembles filters, search, counts, sort and page, with values numbered in clause order', () => {
    const query = journeys()
      .select('journeys.id', 'journeys.title', 'journeys.summary', 'journeys.created_at')
      .aggregate('countDistinct', 'steps.id', 'stepsCount')
      .aggregate('countDistinct', 'comments.id', 'commentsCount')
      .leftJoin('steps', 'steps.journey_id', '=', 'journeys.id')
      .leftJoin('comments', 'comments.journey_id', '=', 'journeys.id')
      .where('journeys.visibility', '=', 'public')
      .where('journeys.author_id', '=', 7)
      .whereNull('journeys.deleted_at')
      .whereSearch(['journeys.title', 'journeys.summary'], 'lyon')
      .groupBy('journeys.id')
      .having('countDistinct', 'steps.id', '>', 0)
      .orderBy('stepsCount', 'desc')
      .limit(20)
      .offset(40)
    expect(query.toSQL()).toEqual({
      text:
        'SELECT "journeys"."id", "journeys"."title", "journeys"."summary", "journeys"."created_at",' +
        ' COUNT(DISTINCT "steps"."id")::integer AS "stepsCount",' +
        ' COUNT(DISTINCT "comments"."id")::integer AS "commentsCount"' +
        ' FROM "journeys"' +
        ' LEFT JOIN "steps" ON "steps"."journey_id" = "journeys"."id"' +
        ' LEFT JOIN "comments" ON "comments"."journey_id" = "journeys"."id"' +
        ' WHERE "journeys"."visibility" = $1 AND "journeys"."author_id" = $2 AND "journeys"."deleted_at" IS NULL' +
        " AND to_tsvector('french', \"journeys\".\"title\" || ' ' || \"journeys\".\"summary\") @@ plainto_tsquery('french', $3)" +
        ' GROUP BY "journeys"."id"' +
        ' HAVING COUNT(DISTINCT "steps"."id")::integer > $4' +
        ' ORDER BY "stepsCount" DESC LIMIT $5 OFFSET $6',
      values: ['public', 7, 'lyon', 0, 20, 40],
    })
  })
})
