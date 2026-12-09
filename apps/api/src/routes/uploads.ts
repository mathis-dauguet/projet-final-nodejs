import { Route, serveUpload } from 'framework'
import { config } from '../config'

// Fichiers téléversés (avatars, puis couvertures des carnets), servis en flux.
// Publique : les noms sont des UUID impossibles à deviner (voir le point 12 des questions ouvertes
// pour les couvertures des carnets privés).
Route.get('/uploads/{path*}', serveUpload(config.upload)).name('uploads.show')
