import { isAbsolute, resolve } from 'node:path'

/**
 * Chemin absolu de `relative` dans `root`, ou undefined s'il pourrait en sortir.
 * Vérification sur le texte seulement (sans toucher au disque) : on refuse le chemin absolu,
 * l'octet nul, la barre oblique inverse, et tout segment vide, « . », « .. » ou caché (« .env »).
 * Sans aucun de ces segments, le chemin résolu reste forcément sous `root`.
 * Les liens symboliques se vérifient ensuite sur le disque (voir serveUpload).
 */
export const resolveInside = (root: string, relative: string): string | undefined => {
  if (relative.includes('\0') || relative.includes('\\') || isAbsolute(relative)) return undefined
  if (relative.split('/').some((segment) => segment === '' || segment.startsWith('.'))) return undefined
  return resolve(root, relative)
}
