// Puts GUN and SEA, from GitHub at the commit named in src/libs.js, beside the relay. A worker may not turn words into a program, so they come as one.
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { libraries } from '../server/libraries.js'

const out = join(dirname(fileURLToPath(import.meta.url)), 'out')
mkdirSync(out, { recursive: true })
writeFileSync(
  join(out, 'gun.js'),
  `export const code = function (window, self, location, module, require) {\n${await libraries(process.env.DATA ?? join(homedir(), '.board')).gun()}\n;return window.GUN }\n`,
)
