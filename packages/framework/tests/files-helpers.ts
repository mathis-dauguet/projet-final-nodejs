import { mkdtemp, rm } from 'node:fs/promises'
import { IncomingMessage } from 'node:http'
import { Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach } from 'vitest'
import type { Config, Context } from '../src/core/types'
import { testContext } from './helpers'

/** Début d'un vrai PNG, suivi de quelques octets. */
export const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-data')])
export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('jpeg-data')])

export const BOUNDARY = 'test-boundary-42'
export const MULTIPART = `multipart/form-data; boundary=${BOUNDARY}`

export interface TestPart {
  headers: string[]
  data: string | Buffer
}

/** Un champ texte. */
export const field = (name: string, value: string): TestPart => ({
  headers: [`Content-Disposition: form-data; name="${name}"`],
  data: value,
})

/** Un fichier ; le type annoncé est volontairement libre (il peut mentir). */
export const file = (name: string, filename: string, data: Buffer, type = 'image/png'): TestPart => ({
  headers: [`Content-Disposition: form-data; name="${name}"; filename="${filename}"`, `Content-Type: ${type}`],
  data,
})

/** Assemble un corps multipart à la main, comme le ferait un navigateur. */
export const multipartBody = (parts: TestPart[], boundary = BOUNDARY): Buffer =>
  Buffer.concat([
    ...parts.flatMap((part) => [
      Buffer.from(`--${boundary}\r\n${part.headers.join('\r\n')}\r\n\r\n`),
      Buffer.from(part.data),
      Buffer.from('\r\n'),
    ]),
    Buffer.from(`--${boundary}--\r\n`),
  ])

/** Contexte dont la requête contient ce corps. */
export const contextWithBody = (body: Buffer, headers: Context['headers'] = { 'content-type': MULTIPART }): Context => {
  const req = new IncomingMessage(new Socket())
  req.push(body)
  req.push(null)
  return testContext({ req, headers })
}

/** Réglages de téléversement pointant vers un répertoire temporaire neuf à chaque test, supprimé ensuite. */
export const useUploadDir = (): { options: () => Config['upload'] } => {
  let dir = ''
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'carnet-uploads-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })
  return { options: () => ({ dir, maxSize: 1024, allowedTypes: ['image/png', 'image/jpeg'] }) }
}
