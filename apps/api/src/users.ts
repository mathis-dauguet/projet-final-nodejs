import { Route, v, type Infer } from 'framework'
import { db } from './database'

/**
 * Accès à la table users. Le hachage du mot de passe n'est lu que par findCredentials :
 * aucune autre requête ne le sélectionne, il ne peut donc jamais partir dans une réponse.
 */

const PROFILE_COLUMNS = [
  'id',
  'email',
  'first_name',
  'last_name',
  'display_name',
  'role',
  'avatar_path',
  'created_at',
  'updated_at',
] as const

const profileRow = v.object({
  id: v.number().int(),
  email: v.string(),
  first_name: v.string(),
  last_name: v.string(),
  display_name: v.string(),
  role: v.string(),
  avatar_path: v.string().nullable(),
  created_at: v.date(),
  updated_at: v.date(),
})

type ProfileRow = Infer<typeof profileRow>

const credentialsRow = v.object({ id: v.number().int(), role: v.string(), password_hash: v.string() })

/** Profil tel que l'API le renvoie (jamais le mot de passe). */
export interface Profile {
  id: number
  email: string
  firstName: string
  lastName: string
  displayName: string
  role: string
  /** URL de l'avatar, servie par la route uploads.show ; null sans avatar. */
  avatarUrl: string | null
  createdAt: Date
  updatedAt: Date
}

const toProfile = (row: ProfileRow): Profile => ({
  id: row.id,
  email: row.email,
  firstName: row.first_name,
  lastName: row.last_name,
  displayName: row.display_name,
  role: row.role,
  avatarUrl: row.avatar_path === null ? null : Route.url('uploads.show', { path: row.avatar_path }),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

/** Courriel comparable : sans espaces autour, en minuscules (« Marie@X.fr » et « marie@x.fr » sont le même compte). */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase()

/** Violation de la contrainte UNIQUE (code PostgreSQL 23505) : ici, le courriel est déjà pris. */
export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === '23505'

export interface NewUser {
  email: string
  passwordHash: string
  firstName: string
  lastName: string
}

/** Crée un compte, toujours avec le rôle « user » (valeur par défaut de la colonne). */
export const createUser = async (user: NewUser): Promise<Profile> => {
  const row = await db
    .table('users')
    .insert({
      email: user.email,
      password_hash: user.passwordHash,
      first_name: user.firstName,
      last_name: user.lastName,
      display_name: `${user.firstName} ${user.lastName}`,
    })
    .returning(...PROFILE_COLUMNS)
    .first(profileRow)
  // INSERT ... RETURNING renvoie toujours la ligne créée.
  if (row === undefined) throw new Error('INSERT did not return the created user')
  return toProfile(row)
}

/** Identifiant, rôle et hachage d'un compte, pour la connexion. */
export const findCredentials = (email: string) =>
  db.table('users').select('id', 'role', 'password_hash').where('email', '=', email).first(credentialsRow)

export const findProfile = async (id: number): Promise<Profile | undefined> => {
  const row = await db.table('users').select(...PROFILE_COLUMNS).where('id', '=', id).first(profileRow)
  return row === undefined ? undefined : toProfile(row)
}

export interface ProfileChanges {
  firstName?: string | undefined
  lastName?: string | undefined
  displayName?: string | undefined
}

/** Met à jour les champs fournis (les autres ne changent pas) et renvoie le profil. */
export const updateProfile = async (id: number, changes: ProfileChanges): Promise<Profile | undefined> => {
  const row = await db
    .table('users')
    .where('id', '=', id)
    .update({
      first_name: changes.firstName,
      last_name: changes.lastName,
      display_name: changes.displayName,
      updated_at: new Date(),
    })
    .returning(...PROFILE_COLUMNS)
    .first(profileRow)
  return row === undefined ? undefined : toProfile(row)
}

/** Chemin actuel de l'avatar (pour supprimer l'ancien fichier après remplacement). */
export const findAvatarPath = async (id: number): Promise<string | null | undefined> => {
  const row = await db.table('users').select('avatar_path').where('id', '=', id).first(v.object({ avatar_path: v.string().nullable() }))
  return row?.avatar_path
}

export const setAvatarPath = async (id: number, path: string): Promise<Profile | undefined> => {
  const row = await db
    .table('users')
    .where('id', '=', id)
    .update({ avatar_path: path, updated_at: new Date() })
    .returning(...PROFILE_COLUMNS)
    .first(profileRow)
  return row === undefined ? undefined : toProfile(row)
}

/** Une page de comptes, du plus récent au plus ancien, avec le nombre total. */
export const listUsers = async (limit: number, offset: number): Promise<{ data: Profile[]; total: number }> => {
  const base = db.table('users')
  const [rows, total] = await Promise.all([
    base.select(...PROFILE_COLUMNS).orderBy('created_at', 'desc').orderBy('id', 'desc').limit(limit).offset(offset).get(profileRow),
    base.count(),
  ])
  return { data: rows.map(toProfile), total }
}
