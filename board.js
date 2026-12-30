#!/usr/bin/env node
// board              brings the boards to every device of yours: http://127.0.0.1:4840
// board mcp          the door for agents, over stdio
// board '<link>'     reads a board somebody shares. Then a tool and its JSON: board '<link>' write '{"papers":[…]}'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const [what, ...rest] = process.argv.slice(2),
  dir = resolve(process.env.DATA ?? join(homedir(), '.board')),
  port = Number(process.env.PORT ?? 4840)
const HELP = `board                         your boards, for every device of yours: http://127.0.0.1:${port}
board mcp                     the door for agents, over stdio
board '<link>'                reads a board somebody shares with you
board '<link>' <tool> <json>  uses one of the tools below on it. - instead of the JSON reads it from stdin

PORT, 4840    DATA, where everything is kept, ~/.board    RELAY, a relay of your own
`
const run = {
  async mcp() {
    const { door } = await import('./server/door.js')
    door(port, dir)
  },
  async serve() {
    const { serve } = await import('./server/serve.js')
    try {
      const s = await serve({ port, dir })
      console.log(`http://127.0.0.1:${s.port}`)
    } catch (e) {
      if (e.code !== 'EADDRINUSE') throw e
      console.log(`It runs already: http://127.0.0.1:${port}`)
    }
  },
  async link() {
    const { once } = await import('./server/once.js')
    console.log(await once(what, dir, ...rest))
    process.exit()
  },
  async help() {
    const { help } = await import('./server/once.js')
    console.log(`${HELP}\n${help()}`)
  },
}
await run[
  what === undefined
    ? 'serve'
    : what === 'mcp'
      ? 'mcp'
      : what.includes('#join=')
        ? rest[0] === 'help'
          ? 'help'
          : 'link'
        : 'help'
]().catch(e => {
  console.error(e.message)
  process.exit(1)
})
