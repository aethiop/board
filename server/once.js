// Somebody was given a link and nothing else: comes in, does one thing, and is gone again. Nothing stays on the computer but the libraries.
import { graph } from '../src/graph.js'
import { gunOn } from '../src/store.js'
import { joinOf } from '../src/relay.js'
import { atomsIn } from './atoms.js'
import { libraries } from './libraries.js'
import { use } from './mcp.js'
import { TOOLS } from './tools.js'

const read = async from => {
  let s = ''
  for await (const d of from.setEncoding('utf8')) s += d
  return s
}
async function once(link, dir, name = 'board', what) {
  if (!joinOf(link)) throw new Error('That is no link to a board')
  if (!Object.hasOwn(TOOLS, name)) throw new Error(`There is no "${name}". There are: ${Object.keys(TOOLS).join(', ')}`)
  const said = what === '-' ? await read(process.stdin) : what,
    args = said ? JSON.parse(said) : {}
  const made = gunOn(await libraries(dir).gun(), { crypto: globalThis.crypto, TextEncoder, TextDecoder }, atomsIn(':memory:'), {
    serves: true,
    WebSocket: false,
  })
  const g = graph({ ...made, pair: await made.SEA.pair({ pq: false }), agent: true }),
    out = await use(g, name, { ...args, board: link })
  await g.done()
  const { id } = await g.enter(link)
  if (!(await g.room(id).settled())) throw new Error('The relay did not take all of it. Try again')
  g.close()
  return out
}
/** All tools and what they take, for whoever reads it on a command line. */
const help = () =>
  Object.entries(TOOLS)
    .map(([name, t]) => `${name}\n  ${t.what}\n  ${JSON.stringify(t.takes)}`)
    .join('\n\n')

export { once, help }
