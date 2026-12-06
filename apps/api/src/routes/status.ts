import { Route } from 'framework'
import { health, metricsReport } from '../controllers/status'

Route.get('/health', health).name('health')
Route.get('/metrics', metricsReport).name('metrics')
