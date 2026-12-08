import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '../src/security/password'

// Coût minimal pour que les tests restent rapides ; l'application lit BCRYPT_COST.
const COST = 4

describe('hashPassword', () => {
  it('never returns the password, and uses the requested cost', async () => {
    const hash = await hashPassword('correct horse battery staple', COST)
    expect(hash).not.toContain('correct horse')
    expect(hash).toMatch(/^\$2b\$04\$/)
  })

  it('uses a new salt each time', async () => {
    const [first, second] = await Promise.all([hashPassword('same', COST), hashPassword('same', COST)])
    expect(first).not.toBe(second)
  })

  it('refuses a cost that bcryptjs would silently change', async () => {
    for (const cost of [3, 32, 10.5, Number.NaN]) {
      await expect(hashPassword('secret', cost)).rejects.toThrow(RangeError)
    }
  })
})

describe('verifyPassword', () => {
  it('accepts the right password and refuses any other', async () => {
    const hash = await hashPassword('secret', COST)
    expect(await verifyPassword('secret', hash)).toBe(true)
    expect(await verifyPassword('Secret', hash)).toBe(false)
    expect(await verifyPassword('', hash)).toBe(false)
  })
})
