import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { text as readText } from 'node:stream/consumers'
import { afterEach, describe, expect, it } from 'vitest'
import { Kernel } from '../src/core/kernel'
import { json } from '../src/core/response'
import { resolveInside } from '../src/files/paths'
import { serveUpload } from '../src/files/serve'
import { multipart, saveUpload, uploadedFile } from '../src/files/upload'
import { errorHandler } from '../src/middlewares/error-handler'
import { Route } from '../src/routing/router'
import { PNG, useUploadDir } from './files-helpers'
import { testConfig, testContext } from './helpers'

const uploads = useUploadDir()

/** Appelle le contrôleur avec ce paramètre de fin de chemin. */
const serve = (path: string | undefined) => {
  const params: Record<string, string> = path === undefined ? {} : { path }
  return serveUpload(uploads.options())(testContext({ params }))
}

const FORGED = [
  '../secret.txt',
  '../../etc/passwd',
  'a/../../secret.txt',
  '..',
  '.',
  './photo.png',
  '/etc/passwd',
  '..\\secret.txt',
  'photo.png\0.txt',
  '.env',
  'sub/.hidden',
  'a//b',
  '',
]

describe('resolveInside', () => {
  it('keeps a plain relative path inside the root', () => {
    expect(resolveInside('/srv/uploads', 'photo.png')).toBe('/srv/uploads/photo.png')
    expect(resolveInside('/srv/uploads', 'sub/photo.png')).toBe('/srv/uploads/sub/photo.png')
  })

  it('refuses every forged path', () => {
    for (const path of FORGED) expect(resolveInside('/srv/uploads', path)).toBeUndefined()
  })
})

describe('serveUpload', () => {
  it('streams the file with its type and size', async () => {
    await writeFile(join(uploads.options().dir, 'photo.png'), PNG)
    const response = await serve('photo.png')
    expect(response.status).toBe(200)
    expect(response.headers).toEqual({ 'content-type': 'image/png', 'content-length': String(PNG.length) })
    expect(response.body).toBeInstanceOf(Readable)
    if (!(response.body instanceof Readable)) return
    const chunks: Buffer[] = []
    for await (const chunk of response.body) chunks.push(Buffer.from(chunk as Buffer))
    expect(Buffer.concat(chunks).equals(PNG)).toBe(true)
  })

  it('serves a file of a sub-directory, with a neutral type for an unknown extension', async () => {
    await mkdir(join(uploads.options().dir, 'sub'))
    await writeFile(join(uploads.options().dir, 'sub', 'notes.txt'), 'hello')
    const response = await serve('sub/notes.txt')
    expect(response.headers['content-type']).toBe('application/octet-stream')
    if (response.body instanceof Readable) await readText(response.body)
  })

  it('answers 404 to every forged path, without revealing anything', async () => {
    for (const path of FORGED) {
      await expect(serve(path)).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' })
    }
  })

  it('answers 404 for a missing file, a directory, or a missing parameter', async () => {
    await mkdir(join(uploads.options().dir, 'sub'))
    for (const path of ['missing.png', 'sub', undefined]) {
      await expect(serve(path)).rejects.toMatchObject({ status: 404 })
    }
  })

  it('answers 404 when the storage directory does not exist', async () => {
    const handler = serveUpload({ dir: join(uploads.options().dir, 'nope') })
    await expect(handler(testContext({ params: { path: 'a.png' } }))).rejects.toMatchObject({ status: 404 })
  })

  describe('symbolic links', () => {
    let outside = ''
    afterEach(async () => {
      await rm(outside, { recursive: true, force: true })
    })

    it('refuses a link that leads out of the directory, and follows one that stays inside', async () => {
      outside = await mkdtemp(join(tmpdir(), 'carnet-outside-'))
      await writeFile(join(outside, 'secret.txt'), 'secret')
      const { dir } = uploads.options()
      await symlink(join(outside, 'secret.txt'), join(dir, 'link.png'))
      await expect(serve('link.png')).rejects.toMatchObject({ status: 404 })

      await writeFile(join(dir, 'real.png'), PNG)
      await symlink(join(dir, 'real.png'), join(dir, 'alias.png'))
      const response = await serve('alias.png')
      expect(response.status).toBe(200)
      if (response.body instanceof Readable) await readText(response.body)
    })
  })
})

describe('upload then download, through the kernel', () => {
  let kernel: Kernel | undefined
  afterEach(async () => {
    await kernel?.stop()
    kernel = undefined
    Route.clear()
  })

  const boot = async () => {
    const options = uploads.options()
    Route.post('/avatar', async (ctx) => {
      const avatar = uploadedFile(ctx, 'avatar')
      if (avatar === undefined) return json({ error: 'missing' }, 422)
      return json({ body: ctx.body, name: await saveUpload(avatar, options) }, 201)
    }).middleware(multipart(options))
    Route.get('/uploads/{path*}', serveUpload(options))
    kernel = new Kernel(testConfig(), { handleSignals: false, middlewares: [errorHandler()] })
    await kernel.start()
    return `http://127.0.0.1:${kernel.port}`
  }

  /** Requête avec un chemin brut : fetch normaliserait « .. » avant l'envoi. */
  const rawGet = (base: string, path: string) =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      const req = httpRequest(`${base}${path}`, { path }, (res) => {
        void readText(res).then((body) => resolve({ status: res.statusCode ?? 0, body }), reject)
      })
      req.on('error', reject)
      req.end()
    })

  it('stores a file sent by a real FormData, then serves the same bytes', async () => {
    const base = await boot()
    const form = new FormData()
    form.append('displayName', 'Adrien')
    form.append('avatar', new Blob([PNG], { type: 'image/png' }), '../../etc/passwd')
    const created = await fetch(`${base}/avatar`, { method: 'POST', body: form })
    expect(created.status).toBe(201)
    const { body, name } = (await created.json()) as { body: unknown; name: string }
    expect(body).toEqual({ displayName: 'Adrien' })
    expect(name).toMatch(/^[0-9a-f-]{36}\.png$/)

    const downloaded = await fetch(`${base}/uploads/${name}`)
    expect(downloaded.status).toBe(200)
    expect(downloaded.headers.get('content-type')).toBe('image/png')
    expect(Buffer.from(await downloaded.arrayBuffer()).equals(PNG)).toBe(true)
  })

  it('answers a forged path with a 404 in the unique error format', async () => {
    const base = await boot()
    for (const path of ['/uploads/..%2f..%2fetc%2fpasswd', '/uploads/%2e%2e/%2e%2e/etc/passwd', '/uploads/.env']) {
      const response = await rawGet(base, path)
      expect(response.status).toBe(404)
      expect(JSON.parse(response.body)).toMatchObject({ error: { code: 'NOT_FOUND' } })
    }
  })

  it('answers 415 in the unique error format for a disguised file', async () => {
    const base = await boot()
    const form = new FormData()
    form.append('avatar', new Blob(['<script>alert(1)</script>'], { type: 'image/png' }), 'photo.png')
    const response = await fetch(`${base}/avatar`, { method: 'POST', body: form })
    expect(response.status).toBe(415)
    expect(await response.json()).toMatchObject({ error: { code: 'UNSUPPORTED_MEDIA_TYPE' } })
  })
})
