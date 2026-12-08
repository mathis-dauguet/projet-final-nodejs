import { describe, expect, it } from 'vitest'
import { DETECTABLE_TYPES, detectType, typeOfExtension } from '../src/files/file-type'
import { JPEG, PNG } from './files-helpers'

const bytes = (...values: (number | string)[]) =>
  Buffer.concat(values.map((value) => (typeof value === 'string' ? Buffer.from(value) : Buffer.from([value]))))

describe('detectType', () => {
  it('recognises JPEG, PNG, GIF and WebP from their first bytes', () => {
    expect(detectType(JPEG)).toEqual({ type: 'image/jpeg', extension: 'jpg' })
    expect(detectType(PNG)).toEqual({ type: 'image/png', extension: 'png' })
    expect(detectType(bytes('GIF87a', 0))).toEqual({ type: 'image/gif', extension: 'gif' })
    expect(detectType(bytes('GIF89a', 0))).toEqual({ type: 'image/gif', extension: 'gif' })
    expect(detectType(bytes('RIFF', 1, 2, 3, 4, 'WEBPVP8 '))).toEqual({ type: 'image/webp', extension: 'webp' })
  })

  it('does not trust a name or a declared type: only the content counts', () => {
    expect(detectType(Buffer.from('<?php system($_GET["c"]); ?>'))).toBeUndefined()
    expect(detectType(Buffer.from('<svg onload="alert(1)"></svg>'))).toBeUndefined()
    expect(detectType(bytes('RIFF', 1, 2, 3, 4, 'WAVE'))).toBeUndefined()
  })

  it('refuses a file shorter than the signature', () => {
    expect(detectType(Buffer.from([0xff, 0xd8]))).toBeUndefined()
    expect(detectType(Buffer.alloc(0))).toBeUndefined()
  })

  it('lists each detectable type once', () => {
    expect(DETECTABLE_TYPES).toEqual(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])
  })
})

describe('typeOfExtension', () => {
  it('gives the type of a generated extension, and a neutral type otherwise', () => {
    expect(typeOfExtension('png')).toBe('image/png')
    expect(typeOfExtension('webp')).toBe('image/webp')
    expect(typeOfExtension('html')).toBe('application/octet-stream')
    expect(typeOfExtension('')).toBe('application/octet-stream')
  })
})
