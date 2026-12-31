// The build goes straight into backend/public, so one folder can be uploaded to the server.
import { rmSync, renameSync } from 'node:fs'
const out = new URL('../backend/public/', import.meta.url)
if (process.argv[2] === 'finish') renameSync(new URL('index.html', out), new URL('app.html', out))
else rmSync(new URL('assets', out), { recursive: true, force: true })
