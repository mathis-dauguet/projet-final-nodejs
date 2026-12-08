import { describe, expect, it } from 'vitest'
import { QueryBuilderError } from '../src/database/identifier'
import { Query } from '../src/database/query'

const table = (name: string) => Query.table(name)

describe('insert', () => {
  it('inserts one row with bound values', () => {
    const query = table('users').insert({ email: 'ada@example.com', display_name: 'Ada', role: 'user' })
    expect(query.toSQL()).toEqual({
      text: 'INSERT INTO "users" ("email", "display_name", "role") VALUES ($1, $2, $3)',
      values: ['ada@example.com', 'Ada', 'user'],
    })
  })

  it('inserts several rows, values matched by column name whatever the key order', () => {
    const query = table('tags').insert([
      { name: 'mer', id: 1 },
      { id: 2, name: 'montagne' },
    ])
    expect(query.toSQL()).toEqual({
      text: 'INSERT INTO "tags" ("name", "id") VALUES ($1, $2), ($3, $4)',
      values: ['mer', 1, 'montagne', 2],
    })
  })

  it('ignores undefined values and keeps null, dates and booleans', () => {
    const date = new Date('2026-12-08T00:00:00Z')
    const query = table('steps').insert({ title: 'Lyon', photo_path: null, step_date: date, description: undefined })
    expect(query.toSQL()).toEqual({
      text: 'INSERT INTO "steps" ("title", "photo_path", "step_date") VALUES ($1, $2, $3)',
      values: ['Lyon', null, date],
    })
  })

  it('returns the requested columns', () => {
    expect(table('users').insert({ email: 'a@b.co' }).returning('id', 'created_at').toSQL().text).toBe(
      'INSERT INTO "users" ("email") VALUES ($1) RETURNING "id", "created_at"',
    )
    expect(table('users').insert({ email: 'a@b.co' }).returning('*').toSQL().text).toBe(
      'INSERT INTO "users" ("email") VALUES ($1) RETURNING *',
    )
  })

  it('rejects no row, a row without value, and rows with different columns', () => {
    expect(() => table('tags').insert([])).toThrow(QueryBuilderError)
    expect(() => table('tags').insert({ name: undefined })).toThrow(QueryBuilderError)
    expect(() => table('tags').insert([{ name: 'a' }, { name: 'b', id: 2 }])).toThrow('row 1')
    expect(() => table('tags').insert([{ name: 'a', id: 1 }, { name: 'b', slug: 'b' }])).toThrow('row 1')
  })

  it('rejects an injected column name, and never puts a value in the SQL text', () => {
    expect(() => table('users').insert({ 'email) VALUES (1); DROP TABLE users; --': 'x' })).toThrow(QueryBuilderError)
    const attack = "'); DROP TABLE users; --"
    const { text, values } = table('users').insert({ email: attack }).toSQL()
    expect(text).not.toContain('DROP')
    expect(values).toEqual([attack])
  })

  it('refuses any clause other than the table', () => {
    expect(() => table('users').where('id', '=', 1).insert({ email: 'a' })).toThrow('insert() cannot be combined with: where')
    expect(() => table('users').select('id').orderBy('id').insert({ email: 'a' })).toThrow(
      'insert() cannot be combined with: select, orderBy',
    )
  })
})

describe('update', () => {
  it('sets bound values, then numbers the WHERE values after them', () => {
    const query = table('journeys').where('id', '=', 5).where('author_id', '=', 7).update({ title: 'Lyon', summary: '' })
    expect(query.toSQL()).toEqual({
      text: 'UPDATE "journeys" SET "title" = $1, "summary" = $2 WHERE "id" = $3 AND "author_id" = $4',
      values: ['Lyon', '', 5, 7],
    })
  })

  it('ignores undefined values, clears a column with null, and supports a soft delete', () => {
    const now = new Date('2026-12-08T10:00:00Z')
    const query = table('comments').where('id', '=', 3).update({ content: undefined, deleted_at: now })
    expect(query.toSQL()).toEqual({ text: 'UPDATE "comments" SET "deleted_at" = $1 WHERE "id" = $2', values: [now, 3] })
    expect(table('users').where('id', '=', 1).update({ avatar_path: null }).toSQL().values).toEqual([null, 1])
  })

  it('returns the requested columns', () => {
    expect(table('users').where('id', '=', 1).update({ display_name: 'Ada' }).returning('id').toSQL().text).toBe(
      'UPDATE "users" SET "display_name" = $1 WHERE "id" = $2 RETURNING "id"',
    )
  })

  it('refuses an update without where, or without any value', () => {
    expect(() => table('users').update({ role: 'admin' })).toThrow('update() without where() would affect every row')
    expect(() => table('users').where('id', '=', 1).update({ role: undefined })).toThrow(QueryBuilderError)
  })

  it('refuses clauses an UPDATE would ignore, and injected column names', () => {
    expect(() => table('users').where('id', '=', 1).limit(1).update({ role: 'user' })).toThrow(
      'update() cannot be combined with: limit',
    )
    expect(() => table('users').where('id', '=', 1).update({ 'role" = \'admin\' --': 'x' })).toThrow(QueryBuilderError)
  })
})

describe('delete', () => {
  it('deletes the rows matching the where clauses', () => {
    expect(table('steps').where('journey_id', '=', 4).delete().toSQL()).toEqual({
      text: 'DELETE FROM "steps" WHERE "journey_id" = $1',
      values: [4],
    })
  })

  it('returns the requested columns', () => {
    expect(table('steps').where('id', '=', 9).delete().returning('id', 'photo_path').toSQL().text).toBe(
      'DELETE FROM "steps" WHERE "id" = $1 RETURNING "id", "photo_path"',
    )
  })

  it('refuses a delete without where', () => {
    expect(() => table('steps').delete()).toThrow('delete() without where() would affect every row')
  })

  it('refuses clauses a DELETE would ignore', () => {
    expect(() =>
      table('steps').where('id', '=', 1).join('journeys', 'journeys.id', '=', 'steps.journey_id').delete(),
    ).toThrow('delete() cannot be combined with: join')
    expect(() =>
      table('steps').where('id', '=', 1).groupBy('id').having('count', '*', '>', 1).offset(2).delete(),
    ).toThrow('delete() cannot be combined with: groupBy, having, offset')
  })
})

describe('immutability', () => {
  it('returning() leaves the original write query unchanged', () => {
    const insert = table('tags').insert({ name: 'mer' })
    insert.returning('id')
    expect(insert.toSQL().text).toBe('INSERT INTO "tags" ("name") VALUES ($1)')
    const update = table('tags').where('id', '=', 1).update({ name: 'mer' })
    update.returning('id')
    expect(update.toSQL().text).toBe('UPDATE "tags" SET "name" = $1 WHERE "id" = $2')
    const remove = table('tags').where('id', '=', 1).delete()
    remove.returning('id')
    expect(remove.toSQL().text).toBe('DELETE FROM "tags" WHERE "id" = $1')
  })
})
