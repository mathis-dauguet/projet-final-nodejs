/** Type reconnu d'après le contenu, et l'extension utilisée pour le nom généré. */
export interface DetectedType {
  type: string
  extension: string
}

/** Octets attendus à une position donnée (null : octet libre). */
interface Signature extends DetectedType {
  bytes: (number | null)[]
}

const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0))

/**
 * Signatures (« nombres magiques ») des types reconnus. Le type annoncé par le client
 * peut mentir : seul le début du fichier fait foi.
 */
const SIGNATURES: Signature[] = [
  { type: 'image/jpeg', extension: 'jpg', bytes: [0xff, 0xd8, 0xff] },
  { type: 'image/png', extension: 'png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: 'image/gif', extension: 'gif', bytes: ascii('GIF87a') },
  { type: 'image/gif', extension: 'gif', bytes: ascii('GIF89a') },
  // RIFF, 4 octets de taille, puis WEBP
  { type: 'image/webp', extension: 'webp', bytes: [...ascii('RIFF'), null, null, null, null, ...ascii('WEBP')] },
]

const matches = (data: Buffer, bytes: (number | null)[]): boolean =>
  data.length >= bytes.length && bytes.every((byte, i) => byte === null || data[i] === byte)

/** Reconnaît le type d'un fichier par ses premiers octets ; undefined si inconnu. */
export const detectType = (data: Buffer): DetectedType | undefined => {
  const found = SIGNATURES.find((signature) => matches(data, signature.bytes))
  return found === undefined ? undefined : { type: found.type, extension: found.extension }
}

/** Types que le framework sait reconnaître. */
export const DETECTABLE_TYPES: readonly string[] = [...new Set(SIGNATURES.map((signature) => signature.type))]

/** Type à annoncer pour une extension servie (celles que saveUpload génère) ; sinon application/octet-stream. */
export const typeOfExtension = (extension: string): string =>
  SIGNATURES.find((signature) => signature.extension === extension)?.type ?? 'application/octet-stream'
