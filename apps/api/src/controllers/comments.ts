import { currentUser, json, noContent, v, type Handler } from 'framework';
import { addComment, deleteComment, findComment, listComments } from '../comments';
import { idParam, limit, MAX_PAGE_SIZE, notFound, offset, readableJourney } from './shared';

const commentsQuery = v.object({ limit, offset });
const commentBody = v.object({ content: v.string().trim().min(1).max(2000) });

export const index: Handler = async (ctx) => {
  const journey = await readableJourney(ctx);
  const input = commentsQuery.parse(Object.fromEntries(ctx.query));
  const pageSize = Math.min(input.limit, MAX_PAGE_SIZE);
  const { data, total } = await listComments(journey.id, pageSize, input.offset);
  return json({ data, total, limit: pageSize, offset: input.offset });
};

export const store: Handler = async (ctx) => {
  const journey = await readableJourney(ctx);
  const { content } = commentBody.parse(ctx.body);
  return json(await addComment(journey.id, currentUser(ctx).id, content), 201);
};

export const destroy: Handler = async (ctx) => {
  const journey = await readableJourney(ctx);
  const comment = await findComment(journey.id, idParam(ctx, 'commentId', 'Comment'));

  if (comment === undefined || comment.author.id !== currentUser(ctx).id) {
    throw notFound('Comment');
  }

  await deleteComment(comment.id);

  return noContent();
};
