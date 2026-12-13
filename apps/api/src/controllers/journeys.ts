import {
  currentUser,
  findCurrentUser,
  json,
  noContent,
  saveUpload,
  uploadedFile,
  v,
  type Context,
  type Handler,
} from 'framework';
import { listComments } from '../comments';
import { config } from '../config';
import { createJourney, deleteJourney, listJourneys, tagsOf, updateJourney, type Journey } from '../journeys';
import { listSteps } from '../steps';
import { id, limit, MAX_PAGE_SIZE, notFound, offset, ownedJourney, readableJourney, text, title } from './shared';

const listQuery = v.object({
  author: id.optional(),
  visibility: v.enum(['private', 'public']).optional(),
  q: v.string().trim().min(1).max(200).optional(),
  sort: v.enum(['created_at', 'stepsCount', 'commentsCount']).default('created_at'),
  limit,
  offset,
});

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
  return json({
    ...page,
    data: page.data.map((journey) => listItemV2(journey, tagsById.get(journey.id) ?? [])),
  });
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
  return json({
    ...journey,
    steps,
    tags: tagsById.get(journey.id) ?? [],
    comments,
  });
};

export const store: Handler = async (ctx) => {
  const input = createBody.parse(ctx.body);
  const cover = uploadedFile(ctx, 'cover');
  const coverPath = cover === undefined ? null : await saveUpload(cover, config.upload);
  const journey = await createJourney({
    ...input,
    authorId: currentUser(ctx).id,
    coverPath,
  });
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
