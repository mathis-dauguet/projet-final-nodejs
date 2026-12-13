import { json, saveUpload, uploadedFile, v, type Handler } from 'framework';
import { config } from '../config';
import { addStep, listSteps, moveStep } from '../steps';
import { idParam, notFound, ownedJourney, text, title } from './shared';

const stepBody = v.object({
  title,
  description: text.default(''),
  date: v.date().coerce(),
  position: v.number().int().min(0).coerce().optional(),
});

const positionBody = v.object({ position: v.number().int().min(0) });

export const store: Handler = async (ctx) => {
  const journey = await ownedJourney(ctx);
  const input = stepBody.parse(ctx.body);
  const photo = uploadedFile(ctx, 'photo');
  const photoPath = photo === undefined ? null : await saveUpload(photo, config.upload);
  await addStep(journey.id, { ...input, position: input.position, photoPath });
  return json({ data: await listSteps(journey.id) }, 201);
};

export const move: Handler = async (ctx) => {
  const journey = await ownedJourney(ctx);
  const stepId = idParam(ctx, 'stepId', 'Step');
  const { position } = positionBody.parse(ctx.body);

  if (!(await moveStep(journey.id, stepId, position))) {
    throw notFound('Step');
  }

  return json({ data: await listSteps(journey.id) });
};
