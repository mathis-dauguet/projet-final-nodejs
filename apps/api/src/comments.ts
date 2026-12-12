import { escapeHtml, v, type Infer } from 'framework';
import { db } from './database';

const commentRow = v.object({
  id: v.number().int(),
  journey_id: v.number().int(),
  author_id: v.number().int(),
  author_name: v.string(),
  content: v.string(),
  created_at: v.date(),
});

type CommentRow = Infer<typeof commentRow>;

const idRow = v.object({ id: v.number().int() });

export interface Comment {
  id: number;
  journeyId: number;
  author: { id: number; displayName: string };
  content: string;
  contentHtml: string;
  createdAt: Date;
}

const toComment = (row: CommentRow): Comment => ({
  id: row.id,
  journeyId: row.journey_id,
  author: { id: row.author_id, displayName: row.author_name },
  content: row.content,
  contentHtml: escapeHtml(row.content),
  createdAt: row.created_at,
});

const comments = (journeyId: number) =>
  db
    .table('comments')
    .select({
      id: 'comments.id',
      journey_id: 'comments.journey_id',
      author_id: 'comments.author_id',
      author_name: 'users.display_name',
      content: 'comments.content',
      created_at: 'comments.created_at',
    })
    .join('users', 'users.id', '=', 'comments.author_id')
    .where('comments.journey_id', '=', journeyId)
    .whereNull('comments.deleted_at');

export const listComments = async (
  journeyId: number,
  limit: number,
  offset: number,
): Promise<{ data: Comment[]; total: number }> => {
  const base = comments(journeyId);
  const [rows, total] = await Promise.all([
    base.orderBy('comments.created_at').orderBy('comments.id').limit(limit).offset(offset).get(commentRow),
    base.count(),
  ]);

  return { data: rows.map(toComment), total };
};

export const findComment = async (journeyId: number, commentId: number): Promise<Comment | undefined> => {
  const row = await comments(journeyId).where('comments.id', '=', commentId).first(commentRow);

  return row === undefined ? undefined : toComment(row);
};

export const addComment = async (journeyId: number, authorId: number, content: string): Promise<Comment> => {
  const row = await db
    .table('comments')
    .insert({ journey_id: journeyId, author_id: authorId, content })
    .returning('id')
    .first(idRow);

  if (row === undefined) {
    throw new Error('INSERT did not return the created comment');
  }

  const created = await findComment(journeyId, row.id);

  if (created === undefined) {
    throw new Error('Created comment not found');
  }

  return created;
};

export const deleteComment = async (commentId: number): Promise<void> => {
  await db.table('comments').where('id', '=', commentId).update({ deleted_at: new Date() }).run();
};
