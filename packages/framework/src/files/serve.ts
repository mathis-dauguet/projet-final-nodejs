import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { extname, sep } from 'node:path'
import { HttpError } from '../core/errors'
import type { Handler } from '../core/types'
import { typeOfExtension } from './file-type'
import { resolveInside } from './paths'
import type { UploadOptions } from './upload'

/** Toujours 404, jamais 403 : on ne révèle pas ce qui existe en dehors des fichiers servis. */
const notFound = (): HttpError => new HttpError(404, 'NOT_FOUND', 'File not found')

/**
 * Contrôleur qui sert les fichiers du répertoire de stockage, en flux : le fichier n'est jamais
 * chargé entier en mémoire. À brancher sur une route à fin de chemin :
 *   Route.get('/uploads/{path*}', serveUpload(config.upload))
 *
 * Deux vérifications : sur le texte du chemin (resolveInside), puis sur le disque, après
 * résolution des liens symboliques, pour qu'un lien ne mène pas hors du répertoire.
 */
export const serveUpload = (options: Pick<UploadOptions, 'dir'>, param = 'path'): Handler => {
  return async (ctx) => {
    const relative = ctx.params[param]
    const path = relative === undefined ? undefined : resolveInside(options.dir, relative)
    if (path === undefined) throw notFound()

    let real: string
    let size: number
    try {
      const [root, file] = await Promise.all([realpath(options.dir), realpath(path)])
      const stats = await stat(file)
      if (!file.startsWith(root + sep) || !stats.isFile()) throw notFound()
      real = file
      size = stats.size
    } catch {
      // Fichier absent, répertoire absent, lien cassé ou qui sort : même réponse.
      throw notFound()
    }

    return {
      status: 200,
      headers: {
        'content-type': typeOfExtension(extname(real).slice(1)),
        'content-length': String(size),
      },
      body: createReadStream(real),
      format: 'json',
    }
  }
}
