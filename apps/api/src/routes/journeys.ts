import { authenticate, multipart, Route, type Handler } from 'framework';
import { config } from '../config';
import {
  destroy,
  destroyComment,
  listJourneyComments,
  listV1,
  listV2,
  moveStepTo,
  showV1,
  showV2,
  store,
  storeComment,
  storeStep,
  update,
} from '../controllers/journeys';

const viewer = authenticate(config.jwt, { optional: true });
const auth = authenticate(config.jwt);
const upload = multipart(config.upload);

const journeyRoutes = (list: Handler, show: Handler): void => {
  Route.group({ prefix: '/journeys', name: 'journeys.' }, () => {
    Route.get('/', list).middleware(viewer).name('index');
    Route.post('/', store).middleware(auth, upload).name('store');
    Route.get('/{journeyId}', show).middleware(viewer).name('show');
    Route.patch('/{journeyId}', update).middleware(auth).name('update');
    Route.delete('/{journeyId}', destroy).middleware(auth).name('destroy');

    Route.group({ prefix: '/{journeyId}/steps', middlewares: [auth], name: 'steps.' }, () => {
      Route.post('/', storeStep).middleware(upload).name('store');
      Route.patch('/{stepId}/position', moveStepTo).name('move');
    });

    Route.group({ prefix: '/{journeyId}/comments', name: 'comments.' }, () => {
      Route.get('/', listJourneyComments).middleware(viewer).name('index');
      Route.post('/', storeComment).middleware(auth).name('store');
      Route.delete('/{commentId}', destroyComment).middleware(auth).name('destroy');
    });
  });
};

Route.group({ version: 'v1' }, () => journeyRoutes(listV1, showV1));
Route.group({ version: 'v2', name: 'v2.' }, () => journeyRoutes(listV2, showV2));
