import { describe, expect, it } from 'vitest'
import { boundaryOf, parseMultipart } from '../src/files/multipart'
import { BOUNDARY, field, file, multipartBody, PNG } from './files-helpers'

const parse = (body: Buffer | string) => parseMultipart(Buffer.isBuffer(body) ? body : Buffer.from(body), BOUNDARY)

/** Vérifie qu'un corps est refusé en 400 INVALID_MULTIPART avec ce message. */
const expectInvalid = (body: string, message: string) =>
  expect(() => parse(body)).toThrow(expect.objectContaining({ status: 400, code: 'INVALID_MULTIPART', message }))

describe('boundaryOf', () => {
  it('reads the boundary, quoted or not', () => {
    expect(boundaryOf('multipart/form-data; boundary=abc')).toBe('abc')
    expect(boundaryOf('multipart/form-data; charset=utf-8; BOUNDARY="a b"')).toBe('a b')
  })

  it('refuses a missing or too long boundary', () => {
    for (const header of [undefined, 'multipart/form-data', `multipart/form-data; boundary=${'x'.repeat(71)}`]) {
      expect(() => boundaryOf(header)).toThrow(expect.objectContaining({ status: 400, code: 'INVALID_MULTIPART' }))
    }
  })
})

describe('parseMultipart', () => {
  it('splits text fields and files', () => {
    const parts = parse(multipartBody([field('title', 'Lisbonne'), file('cover', 'photo.png', PNG)]))
    expect(parts).toHaveLength(2)
    expect(parts[0]).toMatchObject({ name: 'title', filename: undefined, contentType: undefined })
    expect(parts[0]?.data.toString()).toBe('Lisbonne')
    expect(parts[1]).toMatchObject({ name: 'cover', filename: 'photo.png', contentType: 'image/png' })
    expect(parts[1]?.data.equals(PNG)).toBe(true)
  })

  it('keeps any byte in a content, line breaks and dashes included', () => {
    // Seul « \r\n--frontière » termine une partie : la frontière sans retour à la ligne devant reste du contenu.
    const tricky = `ligne 1\r\nligne 2\r\n--pas-la-frontière\r\nx--${BOUNDARY}`
    const [part] = parse(multipartBody([field('text', tricky)]))
    expect(part?.data.toString()).toBe(tricky)
  })

  it('accepts an empty content and an empty form', () => {
    expect(parse(multipartBody([field('empty', '')]))[0]?.data.length).toBe(0)
    expect(parse(`--${BOUNDARY}--`)).toEqual([])
  })

  it('ignores the preamble and the epilogue', () => {
    const body = `preamble\r\n${multipartBody([field('a', '1')]).toString()}epilogue`
    expect(parse(body).map((part) => part.name)).toEqual(['a'])
    expect(parse(`\r\n${multipartBody([field('a', '1')]).toString()}`)).toHaveLength(1)
  })

  it('reads header names in any case, quoted names with escapes, and unquoted names', () => {
    const [part] = parse(
      multipartBody([
        { headers: ['content-disposition: Form-Data; NAME=bio; filename="mon \\"voyage\\".png"'], data: 'x' },
      ]),
    )
    expect(part).toMatchObject({ name: 'bio', filename: 'mon "voyage".png' })
  })

  it('keeps a client file name such as ../../etc/passwd as plain text, never as a path', () => {
    const [part] = parse(multipartBody([file('avatar', '../../etc/passwd', PNG)]))
    expect(part?.filename).toBe('../../etc/passwd')
  })

  it('refuses a body without the boundary', () => {
    expectInvalid('nothing here', 'Missing multipart boundary')
    expectInvalid('--other\r\n\r\n', 'Missing multipart boundary')
  })

  it('refuses a boundary followed by anything but a line break or the final dashes', () => {
    expectInvalid(`--${BOUNDARY}garbage`, 'Malformed multipart boundary')
    expectInvalid(`--${BOUNDARY}`, 'Malformed multipart boundary')
  })

  it('refuses truncated headers and a missing closing boundary', () => {
    expectInvalid(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="a"`, 'Truncated part headers')
    expectInvalid(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="a"\r\n\r\nvalue`, 'Missing closing boundary')
  })

  it('refuses malformed part headers', () => {
    expectInvalid(`--${BOUNDARY}\r\n\r\n\r\nx\r\n--${BOUNDARY}--`, 'Malformed part header')
    expectInvalid(`--${BOUNDARY}\r\nno colon\r\n\r\nx\r\n--${BOUNDARY}--`, 'Malformed part header')
    expectInvalid(`--${BOUNDARY}\r\n: empty name\r\n\r\nx\r\n--${BOUNDARY}--`, 'Malformed part header')
  })

  it('refuses a part that is not form-data, or has no name', () => {
    const body = (header: string) => `--${BOUNDARY}\r\n${header}\r\n\r\nx\r\n--${BOUNDARY}--`
    expectInvalid(body('Content-Type: text/plain'), 'Part without a form-data disposition')
    expectInvalid(body('Content-Disposition: attachment; name="a"'), 'Part without a form-data disposition')
    expectInvalid(body('Content-Disposition: form-data-x; name="a"'), 'Part without a form-data disposition')
    expectInvalid(body('Content-Disposition: form-data'), 'Part without a name')
    expectInvalid(body('Content-Disposition: form-data; name=""'), 'Part without a name')
  })
})
