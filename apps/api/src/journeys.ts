import { Route, v, type Infer, type Transaction } from 'framework';
import { db } from './database';

export type Visibility = 'private' | 'public';
export type JourneySort = 'created_at' | 'stepsCount' | 'commentsCount';

const journeyRow = v.object({
  id: v.number().int(),
  title: v.string(),
  summary: v.string(),
  cover_path: v.string().nullable(),
  visibility: v.enum(['private', 'public']),
  author_id: v.number().int(),
  author_name: v.string(),
  author_avatar: v.string().nullable(),
  created_at: v.date(),
  updated_at: v.date(),
  steps_count: v.number().int(),
  comments_count: v.number().int(),
});

type JourneyRow = Infer<typeof journeyRow>;

const idRow = v.object({ id: v.number().int() });
const tagRow = v.object({ journey_id: v.number().int(), name: v.string() });

export interface Journey {
  id: number;
  title: string;
  summary: string;
  visibility: Visibility;
  coverUrl: string | null;
  author: { id: number; displayName: string; avatarUrl: string | null };
  createdAt: Date;
  updatedAt: Date;
  stepsCount: number;
  commentsCount: number;
}

const uploadUrl = (path: string | null): string | null => (path === null ? null : Route.url('uploads.show', { path }));

const toJourney = (row: JourneyRow): Journey => ({
  id: row.id,
  title: row.title,
  summary: row.summary,
  visibility: row.visibility,
  coverUrl: uploadUrl(row.cover_path),
  author: { id: row.author_id, displayName: row.author_name, avatarUrl: uploadUrl(row.author_avatar) },
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  stepsCount: row.steps_count,
  commentsCount: row.comments_count,
});

const SORT_COLUMNS: Record<JourneySort, string> = {
  created_at: 'journeys.created_at',
  stepsCount: 'steps_count',
  commentsCount: 'comments_count',
};

const journeys = () =>
  db
    .table('journeys')
    .select({
      id: 'journeys.id',
      title: 'journeys.title',
      summary: 'journeys.summary',
      cover_path: 'journeys.cover_path',
      visibility: 'journeys.visibility',
      author_id: 'journeys.author_id',
      author_name: 'users.display_name',
      author_avatar: 'users.avatar_path',
      created_at: 'journeys.created_at',
      updated_at: 'journeys.updated_at',
    })
    .aggregate('countDistinct', 'steps.id', 'steps_count')
    .aggregate('countDistinct', 'comments.id', 'comments_count')
    .join('users', 'users.id', '=', 'journeys.author_id')
    .leftJoin('steps', 'steps.journey_id', '=', 'journeys.id')
    .leftJoin('comments', 'comments.journey_id', '=', 'journeys.id', { whereNull: 'comments.deleted_at' })
    .whereNull('journeys.deleted_at')
    .groupBy('journeys.id', 'users.id');

export interface JourneyFilters {
  authorId: number | undefined;
  visibility: Visibility | undefined;
  search: string | undefined;
  viewerId: number | undefined;
  sort: JourneySort;
  limit: number;
  offset: number;
}

export const listJourneys = async (filters: JourneyFilters): Promise<{ data: Journey[]; total: number }> => {
  let base = journeys();

  if (filters.authorId !== undefined) {
    base = base.where('journeys.author_id', '=', filters.authorId);
  }

  if (filters.viewerId === undefined || filters.authorId !== filters.viewerId) {
    base = base.where('journeys.visibility', '=', 'public');
  }

  if (filters.visibility !== undefined) {
     base = base.where('journeys.visibility', '=', filters.visibility);
  }

  if (filters.search !== undefined) {
    base = base.whereSearch(['journeys.title', 'journeys.summary'], filters.search);
  }

  const [rows, total] = await Promise.all([
    base
      .orderBy(SORT_COLUMNS[filters.sort], 'desc')
      .orderBy('journeys.id', 'desc')
      .limit(filters.limit)
      .offset(filters.offset)
      .get(journeyRow),
    base.count(),
  ]);

  return { data: rows.map(toJourney), total };
};

export const findJourney = async (id: number): Promise<Journey | undefined> => {
  const row = await journeys().where('journeys.id', '=', id).first(journeyRow);
  return row === undefined ? undefined : toJourney(row);
};

export const tagsOf = async (journeyIds: number[]): Promise<Map<number, string[]>> => {
  const rows = await db
    .table('journey_tags')
    .select({ journey_id: 'journey_tags.journey_id', name: 'tags.name' })
    .join('tags', 'tags.id', '=', 'journey_tags.tag_id')
    .whereIn('journey_tags.journey_id', journeyIds)
    .orderBy('tags.name')
    .get(tagRow);

  const tags = new Map<number, string[]>();

  for (const row of rows) {
    tags.set(row.journey_id, [...(tags.get(row.journey_id) ?? []), row.name]);
  }

  return tags;
};

const setTags = async (trx: Transaction, journeyId: number, names: string[]): Promise<void> => {
  await trx.table('journey_tags').where('journey_id', '=', journeyId).delete().run();

  for (const name of new Set(names.map((tag) => tag.toLowerCase()))) {
    let tag = await trx.table('tags').select('id').where('name', '=', name).first(idRow);
    tag ??= await trx.table('tags').insert({ name }).returning('id').first(idRow);

    if (tag === undefined) {
      throw new Error('INSERT did not return the created tag');
    }

    await trx.table('journey_tags').insert({ journey_id: journeyId, tag_id: tag.id }).run();
  }
};

export interface NewJourney {
  authorId: number;
  title: string;
  summary: string;
  visibility: Visibility;
  coverPath: string | null;
  tags: string[];
}

export const createJourney = async (journey: NewJourney): Promise<Journey> => {
  const id = await db.transaction(async (trx) => {
    const row = await trx
      .table('journeys')
      .insert({
        author_id: journey.authorId,
        title: journey.title,
        summary: journey.summary,
        visibility: journey.visibility,
        cover_path: journey.coverPath,
      })
      .returning('id')
      .first(idRow);

    if (row === undefined) {
      throw new Error('INSERT did not return the created journey');
    }

    await setTags(trx, row.id, journey.tags);

    return row.id;
  });

  const created = await findJourney(id);

  if (created === undefined) {
    throw new Error('Created journey not found');
  }

  return created;
};

export interface JourneyChanges {
  title?: string | undefined;
  summary?: string | undefined;
  visibility?: Visibility | undefined;
  tags?: string[] | undefined;
}

export const updateJourney = async (id: number, changes: JourneyChanges): Promise<Journey | undefined> => {
  await db.transaction(async (trx) => {
    await trx
      .table('journeys')
      .where('id', '=', id)
      .update({
        title: changes.title,
        summary: changes.summary,
        visibility: changes.visibility,
        updated_at: new Date(),
      })
      .run();

    if (changes.tags !== undefined) {
      await setTags(trx, id, changes.tags);
    }
  });

  return findJourney(id);
};

export const deleteJourney = async (id: number): Promise<void> => {
  await db.table('journeys').where('id', '=', id).update({ deleted_at: new Date() }).run();
};
