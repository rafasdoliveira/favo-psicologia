import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Secrets of the e2e tests only; the API refuses to start without JWT_SECRET
process.env.JWT_SECRET ??= 'segredo-apenas-dos-testes-e2e-0123456789abcdef'
// The tests send the reminders themselves, whatever the .env of the machine says
process.env.REMINDERS_ENABLED = 'false'
// The photos sent by the tests, out of the folder of who develops
process.env.FILES_DRIVER = 'disk'
process.env.FILES_DIR = join(tmpdir(), 'favo-e2e-files')
