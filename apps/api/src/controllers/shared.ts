import { currentUser, findCurrentUser, HttpError, v, type Context } from 'framework';
import { findJourney, type Journey } from '../journeys';

// Éléments communs aux contrôleurs des carnets, des étapes et des commentaires.

export const id = v.number().int().positive().max(2_147_483_647).coerce();

export const limit = v.number().int().min(1).coerce().default(20);
export const offset = v.number().int().min(0).coerce().default(0);
export const MAX_PAGE_SIZE = 50;

export const title = v.string().trim().min(1).max(200);
export const text = v.string().trim().max(5000);

export const notFound = (resource: string): HttpError => new HttpError(404, 'NOT_FOUND', `${resource} not found`);

export const idParam = (ctx: Context, name: string, resource: string): number => {
  const result = id.check(ctx.params[name], name);

  if (!result.ok) {
    throw notFound(resource);
  }

  return result.value;
};

export const readableJourney = async (ctx: Context): Promise<Journey> => {
  const journey = await findJourney(idParam(ctx, 'journeyId', 'Journey'));

  if (journey === undefined) {
    throw notFound('Journey');
  }

  if (journey.visibility === 'private' && journey.author.id !== findCurrentUser(ctx)?.id) {
    throw notFound('Journey');
  }

  return journey;
};

export const ownedJourney = async (ctx: Context): Promise<Journey> => {
  const journey = await findJourney(idParam(ctx, 'journeyId', 'Journey'));

  if (journey === undefined || journey.author.id !== currentUser(ctx).id) {
    throw notFound('Journey');
  }

  return journey;
};
