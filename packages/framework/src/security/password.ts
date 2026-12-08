import bcrypt from 'bcryptjs'

/** Bornes du coût bcrypt : 2^4 à 2^31 tours. */
const MIN_COST = 4
const MAX_COST = 31

/**
 * Hache un mot de passe avec un sel aléatoire propre à ce hachage (inclus dans le résultat).
 * bcryptjs ramènerait en silence un coût hors bornes : on le refuse ici, pour que le
 * coût utilisé soit toujours celui demandé.
 */
export const hashPassword = (password: string, cost: number): Promise<string> => {
  if (!Number.isInteger(cost) || cost < MIN_COST || cost > MAX_COST) {
    return Promise.reject(new RangeError(`bcrypt cost must be an integer between ${MIN_COST} and ${MAX_COST}`))
  }
  return bcrypt.hash(password, cost)
}

/** Compare un mot de passe à un hachage bcrypt. Le coût et le sel sont lus dans le hachage. */
export const verifyPassword = (password: string, passwordHash: string): Promise<boolean> =>
  bcrypt.compare(password, passwordHash)
