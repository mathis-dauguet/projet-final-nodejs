import { randomUUID } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { HttpError } from '../core/errors'
import type { Config, Context, Middleware } from '../core/types'
import { mediaType, readBody } from '../middlewares/body-parser'
import { detectType } from './file-type'
import { boundaryOf, invalidMultipart, parseMultipart } from './multipart'
import { resolveInside } from './paths'

/** Répertoire, taille maximale d'un fichier et types autorisés (la section upload de la configuration). */
export type UploadOptions = Config['upload']

export interface MultipartOptions extends UploadOptions {
  /** Nombre de fichiers par requête (1 par défaut). */
  maxFiles?: number
  /** Nombre de champs texte (20 par défaut). */
  maxFields?: number
  /** Taille d'un champ texte, en octets (16 Kio par défaut). */
  maxFieldSize?: number
}

/** Fichier reçu et vérifié, encore en mémoire : rien n'est écrit tant que saveUpload n'est pas appelé. */
export interface UploadedFile {
  /** Nom du champ du formulaire. */
  field: string
  /** Nom donné par le client : informatif seulement, jamais utilisé comme chemin. */
  originalName: string
  /** Type reconnu par le contenu (pas celui annoncé par le client). */
  type: string
  extension: string
  size: number
  data: Buffer
}

/** Marge pour les en-têtes des parties et les frontières. */
const OVERHEAD = 64 * 1024

/**
 * Fichiers de chaque requête. Une WeakMap plutôt que ctx.state : les fichiers restent typés,
 * personne d'autre ne peut les remplacer, et ils sont oubliés avec le contexte.
 */
const filesByContext = new WeakMap<Context, UploadedFile[]>()

const fileTooLarge = (field: string, limit: number): HttpError =>
  new HttpError(413, 'FILE_TOO_LARGE', `File "${field}" exceeds ${limit} bytes`, { field, limit })

const unsupportedType = (field: string, allowed: string[]): HttpError =>
  new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', `File "${field}" has a type that is not allowed`, { field, allowed })

/**
 * Lit un corps multipart/form-data : les champs texte vont dans ctx.body (à valider avec
 * v.object, comme du JSON), les fichiers se lisent avec uploadedFile(ctx, champ).
 * Les autres types de corps passent sans changement. Rien n'est écrit sur le disque.
 */
export const multipart = (options: MultipartOptions): Middleware => {
  const maxFiles = options.maxFiles ?? 1
  const maxFields = options.maxFields ?? 20
  const maxFieldSize = options.maxFieldSize ?? 16 * 1024
  const limit = maxFiles * options.maxSize + maxFields * maxFieldSize + OVERHEAD

  return async (ctx, next) => {
    const contentType = ctx.headers['content-type']
    if (mediaType(contentType) !== 'multipart/form-data') return next()
    const boundary = boundaryOf(contentType)
    // Taille annoncée trop grande : refus sans rien lire.
    if (Number(ctx.headers['content-length']) > limit) {
      throw new HttpError(413, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${limit} bytes`, { limit }, { connection: 'close' })
    }

    const fields = new Map<string, string>()
    const files: UploadedFile[] = []
    for (const part of parseMultipart(await readBody(ctx.req, limit), boundary)) {
      if (part.filename === undefined) {
        if (fields.has(part.name)) throw invalidMultipart(`Duplicate field "${part.name}"`)
        if (fields.size === maxFields) throw new HttpError(400, 'TOO_MANY_FIELDS', `At most ${maxFields} fields`)
        if (part.data.length > maxFieldSize) {
          throw new HttpError(413, 'FIELD_TOO_LARGE', `Field "${part.name}" exceeds ${maxFieldSize} bytes`, { field: part.name })
        }
        fields.set(part.name, part.data.toString('utf8'))
        continue
      }
      // Champ fichier laissé vide : le navigateur envoie filename="" sans contenu.
      if (part.filename === '' && part.data.length === 0) continue
      if (files.length === maxFiles) throw new HttpError(400, 'TOO_MANY_FILES', `At most ${maxFiles} file(s)`)
      if (part.data.length > options.maxSize) throw fileTooLarge(part.name, options.maxSize)
      const detected = detectType(part.data)
      if (detected === undefined || !options.allowedTypes.includes(detected.type)) {
        throw unsupportedType(part.name, options.allowedTypes)
      }
      files.push({
        field: part.name,
        originalName: part.filename,
        type: detected.type,
        extension: detected.extension,
        size: part.data.length,
        data: part.data,
      })
    }

    ctx.body = Object.fromEntries(fields)
    filesByContext.set(ctx, files)
    return next()
  }
}

/** Premier fichier reçu dans ce champ, ou undefined. */
export const uploadedFile = (ctx: Context, field: string): UploadedFile | undefined =>
  filesByContext.get(ctx)?.find((file) => file.field === field)

/** Tous les fichiers reçus, dans l'ordre du formulaire. */
export const uploadedFiles = (ctx: Context): UploadedFile[] => [...(filesByContext.get(ctx) ?? [])]

/**
 * Écrit le fichier sous un nom généré (UUID + extension du type reconnu) et renvoie ce nom,
 * à enregistrer en base. Le nom du client n'est jamais utilisé. Le répertoire est créé au besoin.
 */
export const saveUpload = async (file: UploadedFile, options: Pick<UploadOptions, 'dir'>): Promise<string> => {
  await mkdir(options.dir, { recursive: true })
  const name = `${randomUUID()}.${file.extension}`
  // « wx » : échoue plutôt que d'écraser un fichier existant.
  await writeFile(join(options.dir, name), file.data, { flag: 'wx' })
  return name
}

/** Supprime un fichier enregistré (sans erreur s'il n'existe plus). Refuse un nom qui sortirait du répertoire. */
export const deleteUpload = async (name: string, options: Pick<UploadOptions, 'dir'>): Promise<void> => {
  const path = resolveInside(options.dir, name)
  if (path === undefined) throw new RangeError(`Invalid upload name: ${JSON.stringify(name)}`)
  await rm(path, { force: true })
}
