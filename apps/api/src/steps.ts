import { Route, v, type Infer, type Transaction } from 'framework';
import { db } from './database';

const STEP_COLUMNS = ['id', 'title', 'description', 'photo_path', 'position', 'step_date'] as const;

const stepRow = v.object({
  id: v.number().int(),
  title: v.string(),
  description: v.string(),
  photo_path: v.string().nullable(),
  position: v.number().int(),
  step_date: v.date(),
});

type StepRow = Infer<typeof stepRow>;

const idRow = v.object({ id: v.number().int() });

export interface Step {
  id: number;
  title: string;
  description: string;
  photoUrl: string | null;
  position: number;
  date: string;
}

const localDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const toStep = (row: StepRow): Step => ({
  id: row.id,
  title: row.title,
  description: row.description,
  photoUrl: row.photo_path === null ? null : Route.url('uploads.show', { path: row.photo_path }),
  position: row.position,
  date: localDay(row.step_date),
});

export const listSteps = async (journeyId: number): Promise<Step[]> => {
  const rows = await db
    .table('steps')
    .select(...STEP_COLUMNS)
    .where('journey_id', '=', journeyId)
    .orderBy('position')
    .get(stepRow);

  return rows.map(toStep);
};

const placeStep = async (trx: Transaction, journeyId: number, stepId: number, position: number): Promise<boolean> => {
  const steps = await trx
    .table('steps')
    .select('id')
    .where('journey_id', '=', journeyId)
    .orderBy('position')
    .get(idRow);

  const ids = steps.map((step) => step.id).filter((id) => id !== stepId);

  if (ids.length === steps.length) return false;

  ids.splice(position, 0, stepId);

  for (const [index, id] of ids.entries()) {
    await trx.table('steps').where('id', '=', id).update({ position: index }).run();
  }

  return true;
};

export interface NewStep {
  title: string;
  description: string;
  date: Date;
  photoPath: string | null;
  position: number | undefined;
}

export const addStep = async (journeyId: number, step: NewStep): Promise<void> => {
  await db.transaction(async (trx) => {
    const row = await trx
      .table('steps')
      .insert({
        journey_id: journeyId,
        title: step.title,
        description: step.description,
        photo_path: step.photoPath,
        step_date: step.date.toISOString().slice(0, 10),
        position: 0,
      })
      .returning('id')
      .first(idRow);

    if (row === undefined) {
      throw new Error('INSERT did not return the created step');
    }

    await placeStep(trx, journeyId, row.id, step.position ?? Number.MAX_SAFE_INTEGER);
  });
};

export const moveStep = (journeyId: number, stepId: number, position: number): Promise<boolean> =>
  db.transaction((trx) => placeStep(trx, journeyId, stepId, position));
