import { errorToResponse, HttpError, reportError } from '../core/errors'
import type { Context, HttpResponse, Next } from '../core/types'

/** `next()`, mais une erreur devient une réponse : on peut alors la compléter (CORS, en-têtes). */
export const settle = async (ctx: Context, next: Next): Promise<HttpResponse> => {
  try {
    return await next()
  } catch (err) {
    reportError(err, `${ctx.method} ${ctx.path}`)
    return errorToResponse(err, ctx.config.env === 'production')
  }
}

/** Statut de la réponse que produira cette erreur. */
export const statusOf = (err: unknown): number => (err instanceof HttpError ? err.status : 500)

/** Insensible à la casse. */
export const findHeader = (headers: Record<string, string>, name: string): string | undefined => {
  const lower = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) if (key.toLowerCase() === lower) return value
  return undefined
}

/** Copie avec l'en-tête remplacé (insensible à la casse). */
export const withHeader = (response: HttpResponse, name: string, value: string): HttpResponse => {
  const lower = name.toLowerCase()
  const headers: Record<string, string> = {}
  for (const [key, current] of Object.entries(response.headers)) {
    if (key.toLowerCase() !== lower) headers[key] = current
  }
  headers[lower] = value
  return { ...response, headers }
}

/** Copie sans l'en-tête (insensible à la casse). */
export const withoutHeader = (response: HttpResponse, name: string): HttpResponse => {
  const lower = name.toLowerCase()
  const headers = Object.fromEntries(Object.entries(response.headers).filter(([key]) => key.toLowerCase() !== lower))
  return { ...response, headers }
}

/** Ajoute un champ à l'en-tête Vary, sans doublon. */
export const addVary = (response: HttpResponse, field: string): HttpResponse => {
  const fields = (findHeader(response.headers, 'vary') ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')
  if (fields.some((item) => item === '*' || item.toLowerCase() === field.toLowerCase())) return response
  return withHeader(response, 'vary', [...fields, field].join(', '))
}
