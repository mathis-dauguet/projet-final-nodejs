import { readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { json } from '../src/core/response'
import type { Context } from '../src/core/types'
import {
  deleteUpload,
  multipart,
  saveUpload,
  uploadedFile,
  uploadedFiles,
  type MultipartOptions,
  type UploadedFile,
} from '../src/files/upload'
import { testContext } from './helpers'
import { contextWithBody, field, file, JPEG, MULTIPART, multipartBody, PNG, useUploadDir, type TestPart } from './files-helpers'

const uploads = useUploadDir()
const next = () => Promise.resolve(json('ok'))

/** Passe un corps multipart dans le middleware et renvoie le contexte rempli. */
const run = async (parts: TestPart[], extra: Partial<MultipartOptions> = {}) => {
  const ctx = contextWithBody(multipartBody(parts))
  await multipart({ ...uploads.options(), ...extra })(ctx, next)
  return ctx
}

const expectRefused = async (parts: TestPart[], expected: object, extra = {}) =>
  expect(run(parts, extra)).rejects.toMatchObject(expected)

describe('multipart', () => {
  it('puts text fields in ctx.body and keeps the files for uploadedFile', async () => {
    const ctx = await run([field('displayName', 'Adrien'), file('avatar', 'moi.png', PNG)])
    expect(ctx.body).toEqual({ displayName: 'Adrien' })
    expect(uploadedFile(ctx, 'avatar')).toEqual({
      field: 'avatar',
      originalName: 'moi.png',
      type: 'image/png',
      extension: 'png',
      size: PNG.length,
      data: PNG,
    })
    expect(uploadedFile(ctx, 'other')).toBeUndefined()
  })

  it('trusts the content, not the type announced by the client', async () => {
    const ctx = await run([file('avatar', 'photo.png', JPEG, 'image/png')])
    expect(uploadedFile(ctx, 'avatar')).toMatchObject({ type: 'image/jpeg', extension: 'jpg' })
  })

  it('lets other bodies through untouched', async () => {
    const ctx = testContext({ headers: { 'content-type': 'application/json' }, body: { a: 1 } })
    expect((await multipart(uploads.options())(ctx, next)).body).toBe('ok')
    expect(ctx.body).toEqual({ a: 1 })
    expect(uploadedFiles(ctx)).toEqual([])
  })

  it('skips a file input left empty by the browser', async () => {
    const ctx = await run([field('displayName', 'Adrien'), file('avatar', '', Buffer.alloc(0), 'application/octet-stream')])
    expect(uploadedFile(ctx, 'avatar')).toBeUndefined()
  })

  it('accepts several files when allowed, in form order', async () => {
    const ctx = await run([file('a', 'a.png', PNG), file('b', 'b.jpg', JPEG)], { maxFiles: 2 })
    expect(uploadedFiles(ctx).map((f) => f.field)).toEqual(['a', 'b'])
  })

  it('keeps a field named __proto__ as a plain key, without touching the prototype', async () => {
    const ctx = await run([field('__proto__', 'x')])
    expect(Object.getPrototypeOf(ctx.body)).toBe(Object.prototype)
    expect(Object.keys(ctx.body as object)).toEqual(['__proto__'])
  })

  it('refuses a second file by default', async () => {
    await expectRefused([file('a', 'a.png', PNG), file('b', 'b.png', PNG)], { status: 400, code: 'TOO_MANY_FILES' })
  })

  it('refuses a file larger than UPLOAD_MAX_SIZE with 413', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(1024)])
    await expectRefused([file('avatar', 'big.png', big)], {
      status: 413,
      code: 'FILE_TOO_LARGE',
      details: { field: 'avatar', limit: 1024 },
    })
  })

  it('refuses a type that is not allowed, or not recognised, with 415', async () => {
    const gif = Buffer.from('GIF89a-data')
    const fake = Buffer.from('<script>alert(1)</script>')
    for (const data of [gif, fake]) {
      await expectRefused([file('avatar', 'x.png', data)], {
        status: 415,
        code: 'UNSUPPORTED_MEDIA_TYPE',
        details: { field: 'avatar', allowed: ['image/png', 'image/jpeg'] },
      })
    }
  })

  it('bounds the text fields: duplicates, count and size', async () => {
    await expectRefused([field('a', '1'), field('a', '2')], { status: 400, code: 'INVALID_MULTIPART' })
    await expectRefused([field('a', '1'), field('b', '2')], { status: 400, code: 'TOO_MANY_FIELDS' }, { maxFields: 1 })
    await expectRefused([field('a', '12345')], { status: 413, code: 'FIELD_TOO_LARGE' }, { maxFieldSize: 4 })
  })

  it('refuses an announced body that is too large without reading it', async () => {
    const ctx = contextWithBody(Buffer.alloc(0), { 'content-type': MULTIPART, 'content-length': String(10 * 1024 * 1024) })
    await expect(multipart(uploads.options())(ctx, next)).rejects.toMatchObject({ status: 413, code: 'PAYLOAD_TOO_LARGE' })
  })

  it('stops reading a body that grows past the limit', async () => {
    const huge = multipartBody([file('avatar', 'a.png', Buffer.concat([PNG, Buffer.alloc(500 * 1024)]))])
    const ctx = contextWithBody(huge)
    await expect(multipart(uploads.options())(ctx, next)).rejects.toMatchObject({ status: 413, code: 'PAYLOAD_TOO_LARGE' })
  })

  it('refuses a multipart content type without boundary', async () => {
    const ctx = contextWithBody(Buffer.alloc(0), { 'content-type': 'multipart/form-data' })
    await expect(multipart(uploads.options())(ctx, next)).rejects.toMatchObject({ status: 400, code: 'INVALID_MULTIPART' })
  })
})

describe('saveUpload', () => {
  const uploaded = async (): Promise<UploadedFile> => {
    const ctx: Context = await run([file('avatar', '../../etc/passwd', PNG)])
    const found = uploadedFile(ctx, 'avatar')
    if (found === undefined) throw new Error('no file')
    return found
  }

  it('writes the file under a generated name, never the client one', async () => {
    const name = await saveUpload(await uploaded(), uploads.options())
    expect(name).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/)
    expect(await readdir(uploads.options().dir)).toEqual([name])
    expect((await readFile(join(uploads.options().dir, name))).equals(PNG)).toBe(true)
  })

  it('creates the directory when needed, and never reuses a name', async () => {
    const options = { dir: join(uploads.options().dir, 'nested', 'dir') }
    const file = await uploaded()
    const [first, second] = await Promise.all([saveUpload(file, options), saveUpload(file, options)])
    expect(first).not.toBe(second)
    expect((await readdir(options.dir)).sort()).toEqual([first, second].sort())
  })
})

describe('deleteUpload', () => {
  it('removes a saved file, and ignores one that is already gone', async () => {
    const { dir } = uploads.options()
    await writeFile(join(dir, 'a.png'), PNG)
    await deleteUpload('a.png', { dir })
    await expect(stat(join(dir, 'a.png'))).rejects.toThrow()
    await expect(deleteUpload('a.png', { dir })).resolves.toBeUndefined()
  })

  it('refuses a name that would leave the directory', async () => {
    for (const name of ['../secret', '/etc/passwd', 'a/../../b', '.env', '']) {
      await expect(deleteUpload(name, uploads.options())).rejects.toThrow(RangeError)
    }
  })
})
