import {
  currentUser,
  findCurrentUser,
  HttpError,
  json,
  noContent,
  saveUpload,
  uploadedFile,
  v,
  type Context,
  type Handler,
} from 'framework';
import { addComment, deleteComment, findComment, listComments } from '../comments';
import { config } from '../config';
import {
  createJourney,
  deleteJourney,
  findJourney,
  listJourneys,
  tagsOf,
  updateJourney,
  type Journey,
} from '../journeys';
import { addStep, listSteps, moveStep } from '../steps';

const id = v.number().int().positive().max(2_147_483_647).coerce();

const limit = v.number().int().min(1).coerce().default(20);
const offset = v.number().int().min(0).coerce().default(0);
const MAX_PAGE_SIZE = 50;

const listQuery = v.object({
  author: id.optional(),
  visibility: v.enum(['private', 'public']).optional(),
  q: v.string().trim().min(1).max(200).optional(),
  sort: v.enum(['created_at', 'stepsCount', 'commentsCount']).default('created_at'),
  limit,
  offset,
});

const title = v.string().trim().min(1).max(200);
const text = v.string().trim().max(5000);
const tags = v.array(v.string().trim().min(1).max(50)).max(10);

const createBody = v.object({
  title,
  summary: text.default(''),
  visibility: v.enum(['private', 'public']).default('private'),
  tags: tags.default([]),
});

const updateBody = v.object({
  title: title.optional(),
  summary: text.optional(),
  visibility: v.enum(['private', 'public']).optional(),
  tags: tags.optional(),
});

const stepBody = v.object({
  title,
  description: text.default(''),
  date: v.date().coerce(),
  position: v.number().int().min(0).coerce().optional(),
});

const positionBody = v.object({ position: v.number().int().min(0) });

const commentsQuery = v.object({ limit, offset });
const commentBody = v.object({ content: v.string().trim().min(1).max(2000) });

const notFound = (what: string): HttpError => new HttpError(404, 'NOT_FOUND', `${what} not found`);

const idParam = (ctx: Context, name: string, what: string): number => {
  const result = id.check(ctx.params[name], name);

  if (!result.ok) {
    throw notFound(what);
  }

  return result.value;
};

const readableJourney = async (ctx: Context): Promise<Journey> => {
  const journey = await findJourney(idParam(ctx, 'journeyId', 'Journey'));

  if (journey === undefined) {
    throw notFound('Journey');
  }

  if (journey.visibility === 'private' && journey.author.id !== findCurrentUser(ctx)?.id) {
    throw notFound('Journey');
  }

  return journey;
};

const ownedJourney = async (ctx: Context): Promise<Journey> => {
  const journey = await findJourney(idParam(ctx, 'journeyId', 'Journey'));

  if (journey === undefined || journey.author.id !== currentUser(ctx).id) {
    throw notFound('Journey');
  }

  return journey;
};

const listItemV1 = (journey: Journey) => ({
  id: journey.id,
  title: journey.title,
  summary: journey.summary,
  createdAt: journey.createdAt,
  stepsCount: journey.stepsCount,
});

const listItemV2 = (journey: Journey, tagNames: string[]) => ({
  ...listItemV1(journey),
  author: journey.author,
  coverUrl: journey.coverUrl,
  tags: tagNames,
  updatedAt: journey.updatedAt,
});

const journeyPage = async (ctx: Context) => {
  const input = listQuery.parse(Object.fromEntries(ctx.query));
  const pageSize = Math.min(input.limit, MAX_PAGE_SIZE);
  const { data, total } = await listJourneys({
    authorId: input.author,
    visibility: input.visibility,
    search: input.q,
    viewerId: findCurrentUser(ctx)?.id,
    sort: input.sort,
    limit: pageSize,
    offset: input.offset,
  });
  return { data, total, limit: pageSize, offset: input.offset };
};

export const listV1: Handler = async (ctx) => {
  const page = await journeyPage(ctx);
  return json({ ...page, data: page.data.map(listItemV1) });
};

export const listV2: Handler = async (ctx) => {
  const page = await journeyPage(ctx);
  const tagsById = await tagsOf(page.data.map((journey) => journey.id));
  return json({ ...page, data: page.data.map((journey) => listItemV2(journey, tagsById.get(journey.id) ?? [])) });
};

export const showV1: Handler = async (ctx) => {
  const journey = await readableJourney(ctx);
  return json({ ...journey, steps: await listSteps(journey.id) });
};

export const showV2: Handler = async (ctx) => {
  const journey = await readableJourney(ctx);
  const [steps, tagsById, comments] = await Promise.all([
    listSteps(journey.id),
    tagsOf([journey.id]),
    listComments(journey.id, 20, 0),
  ]);
  return json({ ...journey, steps, tags: tagsById.get(journey.id) ?? [], comments });
};

export const store: Handler = async (ctx) => {
  const input = createBody.parse(ctx.body);
  const cover = uploadedFile(ctx, 'cover');
  const coverPath = cover === undefined ? null : await saveUpload(cover, config.upload);
  const journey = await createJourney({ ...input, authorId: currentUser(ctx).id, coverPath });
  return json({ ...journey, steps: [] }, 201);
};

export const update: Handler = async (ctx) => {
  const journey = await ownedJourney(ctx);
  const updated = await updateJourney(journey.id, updateBody.parse(ctx.body));

  if (updated === undefined) {
    throw notFound('Journey');
  }

  return json({ ...updated, steps: await listSteps(journey.id) });
};

export const destroy: Handler = async (ctx) => {
  const journey = await ownedJourney(ctx);
  await deleteJourney(journey.id);
  return noContent();
};

export const storeStep: Handler = async (ctx) => {
  const journey = await ownedJourney(ctx);
  const input = stepBody.parse(ctx.body);
  const photo = uploadedFile(ctx, 'photo');
  const photoPath = photo === undefined ? null : await saveUpload(photo, config.upload);
  await addStep(journey.id, { ...input, position: input.position, photoPath });
  return json({ data: await listSteps(journey.id) }, 201);
};

export const moveStepTo: Handler = async (ctx) => {
  const journey = await ownedJourney(ctx);
  const stepId = idParam(ctx, 'stepId', 'Step');
  const { position } = positionBody.parse(ctx.body);

  if (!(await moveStep(journey.id, stepId, position))) {
    throw notFound('Step');
  }

  return json({ data: await listSteps(journey.id) });
};

export const listJourneyComments: Handler = async (ctx) => {
  const journey = await readableJourney(ctx);
  const input = commentsQuery.parse(Object.fromEntries(ctx.query));
  const pageSize = Math.min(input.limit, MAX_PAGE_SIZE);
  const { data, total } = await listComments(journey.id, pageSize, input.offset);
  return json({ data, total, limit: pageSize, offset: input.offset });
};

export const storeComment: Handler = async (ctx) => {
  const journey = await readableJourney(ctx);
  const { content } = commentBody.parse(ctx.body);
  return json(await addComment(journey.id, currentUser(ctx).id, content), 201);
};

export const destroyComment: Handler = async (ctx) => {
  const journey = await readableJourney(ctx);
  const comment = await findComment(journey.id, idParam(ctx, 'commentId', 'Comment'));

  if (comment === undefined || comment.author.id !== currentUser(ctx).id) {
    throw notFound('Comment');
  }

  await deleteComment(comment.id);

  return noContent();
};
