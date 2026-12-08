import { describe, expect, expectTypeOf, it } from 'vitest'
import { PostgresDatabase, type PoolClientLike, type PoolLike } from '../src/database/database'
import { ResultError } from '../src/database/execute'
import { QueryBuilderError } from '../src/database/identifier'
import { Query } from '../src/database/query'
import type { SqlValue } from '../src/database/sql'
import { v } from '../src/validation/index'

interface Call {
  text: string
  values: SqlValue[]
}

/**
 * Faux pool : enregistre chaque requête et répond avec les lignes prévues, dans l'ordre.
 * Une réponse qui est une Error fait échouer la requête correspondante.
 */
const fakePool = (responses: (unknown[] | Error)[] = [], rowCount: number | null = 0) => {
  const calls: Call[] = []
  const released: boolean[] = []
  let ended = false
  const query = async (text: string, values: SqlValue[]) => {
    calls.push({ text, values })
    const response = responses.shift() ?? []
    if (response instanceof Error) throw response
    return { rows: response, rowCount }
  }
  const client: PoolClientLike = { query, release: (destroy = false) => released.push(destroy) }
  const pool: PoolLike = {
    query,
    connect: async () => client,
    end: async () => {
      ended = true
    },
  }
  return { pool, calls, released, isEnded: () => ended }
}

const userRow = v.object({ id: v.number().int(), email: v.string().email() })

describe('get', () => {
  it('runs the compiled query and returns unknown rows', async () => {
    const { pool, calls } = fakePool([[{ id: 1 }]])
    const rows = await new PostgresDatabase(pool).table('users').where('id', '=', 1).get()
    expect(rows).toEqual([{ id: 1 }])
    expect(calls).toEqual([{ text: 'SELECT * FROM "users" WHERE "id" = $1', values: [1] }])
    expectTypeOf(rows).toEqualTypeOf<unknown[]>()
  })

  it('checks and types rows with a schema, dropping undeclared columns', async () => {
    const { pool } = fakePool([[{ id: 1, email: 'ada@example.com', password_hash: 'secret' }]])
    const rows = await new PostgresDatabase(pool).table('users').get(userRow)
    expect(rows).toEqual([{ id: 1, email: 'ada@example.com' }])
    expectTypeOf(rows).toEqualTypeOf<{ id: number; email: string }[]>()
  })

  it('throws a ResultError (a server bug, not a 422) when a row does not match the schema', async () => {
    const { pool } = fakePool([[{ id: 1, email: 'ada@example.com' }, { id: 'two', email: 'x' }]])
    const error = await new PostgresDatabase(pool).table('users').get(userRow).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ResultError)
    expect(error).not.toHaveProperty('status')
    expect((error as ResultError).issues.map((issue) => issue.path)).toEqual(['1.id', '1.email'])
    expect((error as ResultError).message).toBe(
      'Database row does not match the expected schema: 1.id INVALID_TYPE, 1.email INVALID_EMAIL',
    )
  })

  it('refuses to run a query that is not attached to a database', async () => {
    await expect(Query.table('users').get()).rejects.toThrow(QueryBuilderError)
    await expect(Query.table('users').count()).rejects.toThrow('not attached to a database')
  })
})

describe('first', () => {
  it('adds LIMIT 1 and returns the first row', async () => {
    const { pool, calls } = fakePool([[{ id: 1, email: 'ada@example.com' }]])
    const user = await new PostgresDatabase(pool).table('users').where('email', '=', 'ada@example.com').first(userRow)
    expect(user).toEqual({ id: 1, email: 'ada@example.com' })
    expect(calls[0]).toEqual({ text: 'SELECT * FROM "users" WHERE "email" = $1 LIMIT $2', values: ['ada@example.com', 1] })
    expectTypeOf(user).toEqualTypeOf<{ id: number; email: string } | undefined>()
  })

  it('returns undefined when there is no row, with or without schema', async () => {
    const { pool } = fakePool([[], []])
    const db = new PostgresDatabase(pool)
    expect(await db.table('users').first(userRow)).toBeUndefined()
    expect(await db.table('users').first()).toBeUndefined()
  })
})

describe('count', () => {
  it('counts the filtered rows, without sort or page, in a subquery', async () => {
    const { pool, calls } = fakePool([[{ count: 42 }]])
    const query = new PostgresDatabase(pool)
      .table('journeys')
      .select('id', 'title')
      .where('visibility', '=', 'public')
      .orderBy('created_at', 'desc')
      .limit(20)
      .offset(40)
    expect(await query.count()).toBe(42)
    expect(calls).toEqual([
      {
        text: 'SELECT COUNT(*)::integer AS "count" FROM (SELECT 1 FROM "journeys" WHERE "visibility" = $1) AS "rows"',
        values: ['public'],
      },
    ])
  })

  it('keeps joins, grouping and having', async () => {
    const { pool, calls } = fakePool([[{ count: 3 }]])
    await new PostgresDatabase(pool)
      .table('journeys')
      .leftJoin('steps', 'steps.journey_id', '=', 'journeys.id')
      .groupBy('journeys.id')
      .having('count', 'steps.id', '>', 0)
      .count()
    expect(calls[0]?.text).toBe(
      'SELECT COUNT(*)::integer AS "count" FROM (SELECT 1 FROM "journeys"' +
        ' LEFT JOIN "steps" ON "steps"."journey_id" = "journeys"."id"' +
        ' GROUP BY "journeys"."id" HAVING COUNT("steps"."id")::integer > $1) AS "rows"',
    )
  })

  it('lets the same base query give the total and a page', async () => {
    const { pool, calls } = fakePool([[{ count: 2 }], [{ id: 1 }, { id: 2 }]])
    const base = new PostgresDatabase(pool).table('journeys').where('visibility', '=', 'public')
    const [total, page] = await Promise.all([base.count(), base.orderBy('id').limit(20).get()])
    expect(total).toBe(2)
    expect(page).toHaveLength(2)
    expect(calls[1]?.text).toBe('SELECT * FROM "journeys" WHERE "visibility" = $1 ORDER BY "id" ASC LIMIT $2')
  })

  it('fails loudly if the database returns no row or a malformed count', async () => {
    await expect(new PostgresDatabase(fakePool([[]]).pool).table('t').count()).rejects.toThrow('count() returned no row')
    await expect(new PostgresDatabase(fakePool([[{ count: '3' }]]).pool).table('t').count()).rejects.toThrow(ResultError)
  })
})

describe('writes', () => {
  it('run() returns the number of affected rows, 0 when unknown', async () => {
    const db = new PostgresDatabase(fakePool([], 3).pool)
    expect(await db.table('steps').where('journey_id', '=', 1).delete().run()).toBe(3)
    const unknown = new PostgresDatabase(fakePool([], null).pool)
    expect(await unknown.table('steps').where('journey_id', '=', 1).update({ position: 0 }).run()).toBe(0)
  })

  it('reads RETURNING rows with a schema', async () => {
    const { pool, calls } = fakePool([[{ id: 7, email: 'ada@example.com' }]])
    const user = await new PostgresDatabase(pool)
      .table('users')
      .insert({ email: 'ada@example.com', password_hash: 'hash' })
      .returning('id', 'email')
      .first(userRow)
    expect(user).toEqual({ id: 7, email: 'ada@example.com' })
    expect(calls[0]?.text).toBe('INSERT INTO "users" ("email", "password_hash") VALUES ($1, $2) RETURNING "id", "email"')
  })

  it('passes the executor to update and delete', async () => {
    const { pool, calls } = fakePool([[{ id: 1 }], [{ id: 2 }]])
    const db = new PostgresDatabase(pool)
    expect(await db.table('t').where('id', '=', 1).update({ name: 'a' }).returning('id').get()).toEqual([{ id: 1 }])
    expect(await db.table('t').where('id', '=', 2).delete().returning('id').first()).toEqual({ id: 2 })
    expect(calls).toHaveLength(2)
  })
})

describe('PostgresDatabase lifecycle', () => {
  it('connect() checks that the database answers', async () => {
    const { pool, calls } = fakePool()
    await new PostgresDatabase(pool).connect()
    expect(calls).toEqual([{ text: 'SELECT 1', values: [] }])
  })

  it('connect() fails when the database does not answer', async () => {
    const { pool } = fakePool([new Error('connection refused')])
    await expect(new PostgresDatabase(pool).connect()).rejects.toThrow('connection refused')
  })

  it('close() ends the pool', async () => {
    const fake = fakePool()
    await new PostgresDatabase(fake.pool).close()
    expect(fake.isEnded()).toBe(true)
  })

  it('fromUrl() builds a real pg pool without opening any connection', async () => {
    const db = PostgresDatabase.fromUrl('postgres://user:pass@127.0.0.1:1/none')
    expect(db).toBeInstanceOf(PostgresDatabase)
    expect(db.table('users').toSQL().text).toBe('SELECT * FROM "users"')
    await db.close()
  })
})

describe('transaction', () => {
  it('commits when the work succeeds, on one connection, and returns its result', async () => {
    const { pool, calls, released } = fakePool([[], [{ id: 5 }], [], []])
    const id = await new PostgresDatabase(pool).transaction(async (trx) => {
      const journey = await trx.table('journeys').insert({ title: 'Lyon' }).returning('id').first(v.object({ id: v.number() }))
      await trx.table('steps').insert({ journey_id: journey?.id ?? 0, title: 'Gare' }).run()
      return journey?.id
    })
    expect(id).toBe(5)
    expect(calls.map((call) => call.text.split(' ')[0])).toEqual(['BEGIN', 'INSERT', 'INSERT', 'COMMIT'])
    expect(released).toEqual([false])
  })

  it('rolls back, releases the connection and rethrows when the work fails', async () => {
    const { pool, calls, released } = fakePool()
    const failure = new Error('step position taken')
    await expect(
      new PostgresDatabase(pool).transaction(async (trx) => {
        await trx.table('steps').insert({ title: 'Gare' }).run()
        throw failure
      }),
    ).rejects.toBe(failure)
    expect(calls.map((call) => call.text.split(' ')[0])).toEqual(['BEGIN', 'INSERT', 'ROLLBACK'])
    expect(released).toEqual([false])
  })

  it('destroys the connection when even ROLLBACK fails, and still rethrows the original error', async () => {
    const { pool, released } = fakePool([[], new Error('query failed'), new Error('connection lost')])
    await expect(
      new PostgresDatabase(pool).transaction(async (trx) => {
        await trx.table('steps').insert({ title: 'Gare' }).run()
      }),
    ).rejects.toThrow('query failed')
    expect(released).toEqual([true])
  })
})
