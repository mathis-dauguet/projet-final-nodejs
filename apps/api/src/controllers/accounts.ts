import {
  currentUser,
  deleteUpload,
  hashPassword,
  HttpError,
  json,
  saveUpload,
  signToken,
  uploadedFile,
  v,
  ValidationError,
  verifyPassword,
  type Handler,
} from 'framework'
import { config } from '../config'
import {
  createUser,
  findAvatarPath,
  findCredentials,
  findProfile,
  isUniqueViolation,
  listUsers,
  normalizeEmail,
  setAvatarPath,
  updateProfile as saveProfile,
} from '../users'

// ---------- Schémas des corps de requête ----------

const name = v.string().trim().min(1).max(100)

const registerBody = v.object({
  firstName: name,
  lastName: name,
  email: v.string().trim().max(255).email(),
  // bcrypt ne lit que 72 octets : la limite en octets est vérifiée à part (checkPasswordBytes).
  password: v.string().min(8).max(72),
})

const loginBody = v.object({
  email: v.string().trim().max(255),
  password: v.string().max(1024),
})

const profileBody = v.object({
  firstName: name.optional(),
  lastName: name.optional(),
  displayName: name.optional(),
})

const adminListQuery = v.object({
  page: v.number().int().min(1).coerce().default(1),
  limit: v.number().int().min(1).coerce().default(20),
})

const ADMIN_MAX_PAGE_SIZE = 100

/** Au-delà de 72 octets, bcrypt ignore la fin : deux mots de passe différents seraient confondus. */
const PASSWORD_MAX_BYTES = 72

const checkPasswordBytes = (password: string): void => {
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    throw new ValidationError([
      { path: 'password', code: 'TOO_LONG', message: `Must be at most ${PASSWORD_MAX_BYTES} bytes` },
    ])
  }
}

// ---------- Réponses qui ne révèlent rien ----------

/** Inscription refusée : ne dit pas que le courriel est déjà pris. */
const registrationFailed = (): HttpError => new HttpError(409, 'REGISTRATION_FAILED', 'Registration failed')

/** Connexion refusée : identique pour un compte inexistant et un mauvais mot de passe. */
const invalidCredentials = (): HttpError => new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password')

/** Le compte du jeton n'existe plus (supprimé depuis la connexion). */
const accountGone = (): HttpError => new HttpError(401, 'UNAUTHENTICATED', 'Authentication required')

/**
 * Hachage de référence, au même coût que les vrais : sans compte, la connexion compare quand
 * même le mot de passe à ce hachage, pour répondre en autant de temps qu'avec un compte.
 * Calculé une seule fois, dès le chargement : calculé à la première connexion sans compte,
 * il la rendrait deux fois plus lente, et cet écart trahirait justement le compte inexistant.
 */
let dummyHash: Promise<string> | undefined
const getDummyHash = (): Promise<string> => (dummyHash ??= hashPassword('no-account-placeholder', config.bcryptCost))
// Le catch évite un rejet non géré si BCRYPT_COST est invalide : le kernel refuse alors de démarrer.
void getDummyHash().catch(() => undefined)

// ---------- Contrôleurs ----------

/** POST /auth/register : inscription. Le rôle n'est jamais lu dans le corps : toujours « user ». */
export const register: Handler = async ({ body }) => {
  const input = registerBody.parse(body)
  checkPasswordBytes(input.password)
  // Haché avant de toucher la base : même temps de réponse, que le courriel soit libre ou non.
  const passwordHash = await hashPassword(input.password, config.bcryptCost)
  try {
    const profile = await createUser({
      email: normalizeEmail(input.email),
      passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
    })
    return json(profile, 201)
  } catch (error) {
    if (isUniqueViolation(error)) throw registrationFailed()
    throw error
  }
}

/** POST /auth/login : échange courriel et mot de passe contre un jeton signé. */
export const login: Handler = async ({ body }) => {
  const input = loginBody.parse(body)
  const account = await findCredentials(normalizeEmail(input.email))
  const valid = await verifyPassword(input.password, account?.password_hash ?? (await getDummyHash()))
  if (account === undefined || !valid) throw invalidCredentials()
  return json({
    token: signToken({ id: account.id, role: account.role }, config.jwt),
    tokenType: 'Bearer',
    expiresIn: config.jwt.expiresIn,
  })
}

/** GET /me : profil du compte associé au jeton. */
export const showProfile: Handler = async (ctx) => {
  const profile = await findProfile(currentUser(ctx).id)
  if (profile === undefined) throw accountGone()
  return json(profile)
}

/** PATCH /me : prénom, nom et nom affiché, chacun facultatif. */
export const updateProfile: Handler = async (ctx) => {
  const changes = profileBody.parse(ctx.body)
  const profile = await saveProfile(currentUser(ctx).id, changes)
  if (profile === undefined) throw accountGone()
  return json(profile)
}

/**
 * PUT /me/avatar : champ de fichier « avatar ». Ordre choisi pour ne laisser aucun fichier
 * orphelin : enregistrer le nouveau, mettre à jour la base, puis supprimer l'ancien.
 */
export const updateAvatar: Handler = async (ctx) => {
  const { id } = currentUser(ctx)
  const avatar = uploadedFile(ctx, 'avatar')
  if (avatar === undefined) {
    throw new ValidationError([{ path: 'avatar', code: 'REQUIRED', message: 'An image file is required' }])
  }
  const previous = await findAvatarPath(id)
  const saved = await saveUpload(avatar, config.upload)
  let profile
  try {
    profile = await setAvatarPath(id, saved)
  } catch (error) {
    await deleteUpload(saved, config.upload)
    throw error
  }
  if (profile === undefined) {
    await deleteUpload(saved, config.upload)
    throw accountGone()
  }
  if (typeof previous === 'string') await deleteUpload(previous, config.upload)
  return json(profile)
}

/** GET /admin/users : liste paginée des comptes, réservée aux admins. */
export const listAccounts: Handler = async ({ query }) => {
  const input = adminListQuery.parse(Object.fromEntries(query))
  const page = input.page
  const limit = Math.min(input.limit, ADMIN_MAX_PAGE_SIZE)
  const { data, total } = await listUsers(limit, (page - 1) * limit)
  return json({ data, total, page, limit })
}
