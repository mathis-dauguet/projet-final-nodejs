import { authenticate, multipart, Route, type Handler } from 'framework';
import { config } from '../config';
import * as comments from '../controllers/comments';
import { destroy, listV1, listV2, showV1, showV2, store, update } from '../controllers/journeys';
import * as steps from '../controllers/steps';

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
      Route.post('/', steps.store).middleware(upload).name('store');
      Route.patch('/{stepId}/position', steps.move).name('move');
    });

    Route.group({ prefix: '/{journeyId}/comments', name: 'comments.' }, () => {
      Route.get('/', comments.index).middleware(viewer).name('index');
      Route.post('/', comments.store).middleware(auth).name('store');
      Route.delete('/{commentId}', comments.destroy).middleware(auth).name('destroy');
    });
  });
};

Route.group({ version: 'v1' }, () => journeyRoutes(listV1, showV1));
Route.group({ version: 'v2', name: 'v2.' }, () => journeyRoutes(listV2, showV2));
