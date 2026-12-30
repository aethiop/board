// What the tests share: the program itself, and a peer in a folder of its own that is gone again afterwards.
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = dirname(fileURLToPath(import.meta.url)),
  FILE = join(HERE, '../board.js')
// No project of this computer: nothing here may see any.
process.env.T3_FILE = ''
export const G = Object.assign(
  {},
  ...(await Promise.all(
    [
      'src/graph.js',
      'src/layout.js',
      'src/words.js',
      'src/store.js',
      'src/flow.js',
      'src/relay.js',
      'server/serve.js',
      'server/projects.js',
      'server/atoms.js',
    ].map(f => import('../' + f)),
  )),
)
export const wait = ms => new Promise(ok => setTimeout(ok, ms))
/** Until something is so, or it takes too long. */
export async function until(is, ms = 4000) {
  for (const end = Date.now() + ms; ;) {
    const x = await is()
    if (x) return x
    if (Date.now() > end) throw new Error('It did not come: ' + is)
    await wait(15)
  }
}

/** The libraries are fetched once for all tests, or taken from where the program keeps them already. */
const LIB = join(tmpdir(), 'graph-tests-lib')
if (!existsSync(LIB)) {
  mkdirSync(LIB)
}
export function folder() {
  const dir = mkdtempSync(join(tmpdir(), 'graph-'))
  symlinkSync(LIB, join(dir, 'lib'))
  return dir
}
export const gone = dir => rmSync(dir, { recursive: true, force: true })

/** A peer with a key of its own, on a port that is free. */
export async function peer(t, { names, keyless, dir = folder() } = {}) {
  if (names) writeFileSync(join(dir, 'names.txt'), names.join('\n'))
  const s = await G.serve({ port: 0, dir })
  let open = true
  s.stop = async () => {
    if (open) {
      open = false
      await s.close()
    }
  }
  s.dir = dir
  if (!keyless && !s.graph()) {
    s.pair = await s.SEA.pair({ pq: false })
    s.enter(s.pair)
  }
  t.after(async () => {
    await s.stop()
    gone(dir)
  })
  s.url = `http://127.0.0.1:${s.port}`
  await fetch(s.url + '/npm/nothing') // waits until all libraries are there
  s.post = (path, what, headers = {}) =>
    fetch(s.url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(what),
    })
  let n = 0
  /** Says something as an agent does, from a folder. */
  s.tool = async (name, args = {}, from = '/tmp/elsewhere') => {
    const r = await (
      await s.post(
        '/mcp',
        { jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } },
        { 'x-folder': encodeURIComponent(from) },
      )
    ).json()
    if (r.error) throw new Error(r.error.message)
    const text = r.result.content[0].text
    if (r.result.isError) throw new Error(text)
    return text
  }
  return s
}
/** The id behind a line such as "- `k3f9a2` Its name". */
export const idOf = (text, name) =>
  text
    .split('\n')
    .find(l => l.includes(name))
    ?.match(/`([a-z0-9]+)`/)?.[1]
export const HOME = homedir()
