import { HttpError } from '../core/errors'

/** Une partie d'un corps multipart/form-data : un champ texte, ou un fichier si filename est présent. */
export interface MultipartPart {
  name: string
  /** Nom donné par le client : informatif seulement, jamais utilisé comme chemin. */
  filename: string | undefined
  /** Type annoncé par le client : il peut mentir, le téléversement ne s'y fie pas. */
  contentType: string | undefined
  data: Buffer
}

export const invalidMultipart = (message: string): HttpError => new HttpError(400, 'INVALID_MULTIPART', message)

const CRLF = Buffer.from('\r\n')
const DASHES = Buffer.from('--')
const HEADERS_END = Buffer.from('\r\n\r\n')

/** Paramètres d'en-tête : ; nom="valeur entre guillemets" ou ; nom=valeur */
const PARAMETER = /;\s*([^\s=;]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s;]*))/g

/**
 * Frontière lue dans « Content-Type: multipart/form-data; boundary=... ».
 * La RFC 2046 la limite à 70 caractères.
 */
export const boundaryOf = (contentType: string | undefined): string => {
  const match = /;\s*boundary=(?:"([^"]+)"|([^\s;]+))/i.exec(contentType ?? '')
  const boundary = match?.[1] ?? match?.[2]
  if (boundary === undefined || boundary.length > 70) throw invalidMultipart('Missing or invalid multipart boundary')
  return boundary
}

/** Paramètres d'un en-tête, noms en minuscules : form-data; name="avatar"; filename="a.png" */
const parameters = (value: string): Map<string, string> => {
  const found = new Map<string, string>()
  // Le nom est toujours capturé, et l'une des deux formes de valeur aussi (la forme sans
  // guillemets peut être vide) : String() ne sert qu'à le dire au typage.
  for (const [, name, quoted, bare] of value.matchAll(PARAMETER)) {
    found.set(String(name).toLowerCase(), quoted === undefined ? String(bare) : quoted.replace(/\\(.)/g, '$1'))
  }
  return found
}

/** En-têtes d'une partie, noms en minuscules. */
const partHeaders = (block: string): Map<string, string> => {
  const headers = new Map<string, string>()
  for (const line of block.split('\r\n')) {
    const colon = line.indexOf(':')
    if (colon <= 0) throw invalidMultipart('Malformed part header')
    headers.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim())
  }
  return headers
}

const toPart = (block: string, data: Buffer): MultipartPart => {
  const headers = partHeaders(block)
  const disposition = headers.get('content-disposition') ?? ''
  if (!/^form-data\s*(;|$)/i.test(disposition)) throw invalidMultipart('Part without a form-data disposition')
  const params = parameters(disposition)
  const name = params.get('name')
  if (name === undefined || name === '') throw invalidMultipart('Part without a name')
  return { name, filename: params.get('filename'), contentType: headers.get('content-type'), data }
}

/** Position de la première frontière : au tout début, ou après un préambule suivi de \r\n. */
const firstDelimiter = (body: Buffer, delimiter: Buffer, nextDelimiter: Buffer): number => {
  if (body.subarray(0, delimiter.length).equals(delimiter)) return 0
  const found = body.indexOf(nextDelimiter)
  if (found === -1) throw invalidMultipart('Missing multipart boundary')
  return found + CRLF.length
}

/**
 * Découpe un corps multipart/form-data déjà lu (sa taille est bornée par l'appelant).
 *
 *   --frontière\r\n
 *   Content-Disposition: form-data; name="title"\r\n
 *   \r\n
 *   Lisbonne\r\n
 *   --frontière--
 *
 * Le contenu d'une partie s'arrête à « \r\n--frontière » : il peut donc contenir n'importe quel
 * octet, y compris des retours à la ligne. Ce qui précède la première frontière (préambule) et
 * suit la dernière (épilogue) est ignoré, comme le prévoit la RFC 2046.
 */
export const parseMultipart = (body: Buffer, boundary: string): MultipartPart[] => {
  const delimiter = Buffer.from(`--${boundary}`)
  const nextDelimiter = Buffer.from(`\r\n--${boundary}`)

  const parts: MultipartPart[] = []
  let position = firstDelimiter(body, delimiter, nextDelimiter)
  for (;;) {
    position += delimiter.length
    const after = body.subarray(position, position + 2)
    if (after.equals(DASHES)) return parts
    if (!after.equals(CRLF)) throw invalidMultipart('Malformed multipart boundary')

    const headersEnd = body.indexOf(HEADERS_END, position)
    if (headersEnd === -1) throw invalidMultipart('Truncated part headers')
    const contentStart = headersEnd + HEADERS_END.length
    const contentEnd = body.indexOf(nextDelimiter, contentStart)
    if (contentEnd === -1) throw invalidMultipart('Missing closing boundary')

    const block = body.subarray(position + CRLF.length, headersEnd).toString('utf8')
    parts.push(toPart(block, body.subarray(contentStart, contentEnd)))
    position = contentEnd + CRLF.length
  }
}
