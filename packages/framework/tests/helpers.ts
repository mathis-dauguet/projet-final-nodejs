import { randomBytes } from 'node:crypto'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { loadConfig } from '../src/core/config'
import type { Config, Context } from '../src/core/types'

/** Configuration valide pour les tests : le secret est tiré au hasard, rien n'est en dur. */
export const testConfig = (overrides: Partial<Config> = {}): Config => ({
  ...loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '0',
    DATABASE_URL: 'postgres://localhost:5432/test',
    JWT_SECRET: randomBytes(32).toString('hex'),
  }),
  ...overrides,
})

/** Contexte de requête factice, pour tester un middleware sans démarrer de serveur. */
export const testContext = (overrides: Partial<Context> = {}): Context => {
  const req = new IncomingMessage(new Socket())
  return {
    req,
    res: new ServerResponse(req),
    method: 'GET',
    path: '/',
    headers: {},
    ip: '203.0.113.1',
    params: {},
    query: new URLSearchParams(),
    version: 'v1',
    route: undefined,
    body: undefined,
    state: {},
    config: testConfig(),
    ...overrides,
  }
}
