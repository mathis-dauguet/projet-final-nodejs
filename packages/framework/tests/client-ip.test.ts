import { IncomingMessage } from 'node:http'
import { Socket } from 'node:net'
import { describe, expect, it } from 'vitest'
import { clientIp } from '../src/core/kernel'

/** Requête factice venant de `socketIp`, avec d'éventuels en-têtes. */
const request = (socketIp: string | undefined, headers: Record<string, string | string[]> = {}): IncomingMessage => {
  const socket = new Socket()
  Object.defineProperty(socket, 'remoteAddress', { value: socketIp })
  const req = new IncomingMessage(socket)
  Object.assign(req.headers, headers)
  return req
}

describe('clientIp', () => {
  it('uses the socket address when the proxy is not trusted', () => {
    expect(clientIp(request('10.0.0.2', { 'x-forwarded-for': '6.6.6.6' }), false)).toBe('10.0.0.2')
    expect(clientIp(request(undefined), false)).toBe('')
  })

  it('reads the entry added by our proxy (the last one) when it is trusted', () => {
    // Le client a forgé 6.6.6.6 ; notre proxy a ajouté la vraie adresse à la fin.
    expect(clientIp(request('10.0.0.2', { 'x-forwarded-for': '6.6.6.6, 203.0.113.7' }), true)).toBe('203.0.113.7')
    expect(clientIp(request('10.0.0.2', { 'x-forwarded-for': '203.0.113.7' }), true)).toBe('203.0.113.7')
  })

  it('falls back to the socket address without a usable header', () => {
    expect(clientIp(request('10.0.0.2'), true)).toBe('10.0.0.2')
    expect(clientIp(request('10.0.0.2', { 'x-forwarded-for': '1.1.1.1, ' }), true)).toBe('10.0.0.2')
  })
})
