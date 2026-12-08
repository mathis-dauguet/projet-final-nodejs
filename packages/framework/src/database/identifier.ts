/**
 * Erreur de construction d'une requête : un nom de table ou de colonne invalide,
 * un opérateur inconnu... C'est une erreur du développeur, jamais du client :
 * elle donne une 500, avec un message générique en production.
 */
export class QueryBuilderError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QueryBuilderError'
  }
}

// Un nom SQL simple : une lettre ou "_", puis lettres, chiffres ou "_". Ni espace, ni guillemet, ni point-virgule.
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/

/**
 * Un nom de table ou d'alias, vérifié puis mis entre guillemets : "journeys".
 * Un nom ne peut pas être un paramètre lié ($1) en SQL : c'est ce format strict qui empêche l'injection.
 */
export const quoteName = (name: string): string => {
  if (!NAME.test(name)) throw new QueryBuilderError(`Invalid SQL name: ${JSON.stringify(name)}`)
  return `"${name}"`
}

/** Une colonne, éventuellement préfixée par sa table : "created_at" ou "journeys"."created_at". */
export const quoteColumn = (column: string): string => {
  const parts = column.split('.')
  if (parts.length > 2) throw new QueryBuilderError(`Invalid column name: ${JSON.stringify(column)}`)
  return parts.map(quoteName).join('.')
}

/** Une colonne à sélectionner : comme quoteColumn, mais accepte aussi * et table.*. */
export const quoteSelectable = (column: string): string => {
  if (column === '*') return '*'
  if (column.endsWith('.*')) return `${quoteName(column.slice(0, -2))}.*`
  return quoteColumn(column)
}
