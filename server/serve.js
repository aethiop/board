// The peer: a computer of your own that keeps everything, brings the page to every device of yours and lets agents read and write.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { until } from '../src/flow.js'
import { graph } from '../src/graph.js'
import { at as RELAY, joinOf } from '../src/relay.js'
import { gunOn } from '../src/store.js'
import { atomsIn } from './atoms.js'
import { inside, libraries } from './libraries.js'
import { mcp } from './mcp.js'
import { projects } from './projects.js'
import { socket } from './socket.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
/** What may be fetched: the page itself and nothing else of this folder. */
const ICONS = { svg: 'image/svg+xml', png: 'image/png', json: 'application/manifest+json' }
const typeOf = path => {
  if (path === '/style.css') return 'text/css; charset=utf-8'
  if (/^\/src\/(page\/)?[a-z]+\.js$/.test(path) && existsSync(join(ROOT, path))) return 'text/javascript; charset=utf-8'
  const [, icon] = /^\/icons\/[a-z\d-]+\.(svg|png|json)$/.exec(path) ?? []
  if (icon && existsSync(join(ROOT, path))) return ICONS[icon]
}
const file = path => inside(readFileSync(join(ROOT, path), 'utf8'))
const PARTS = ['pub', 'priv', 'epub', 'epriv']
const body = async q => {
  const all = []
  let n = 0
  for await (const p of q) {
    n += p.length
    if (n > 8e6) throw new Error('Too large')
    all.push(p)
  }
  return Buffer.concat(all).toString()
}

async function serve({ port, dir }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const lib = libraries(
      dir,
      ['index.html', 'style.css'].map(f => readFileSync(join(ROOT, f), 'utf8')),
    ),
    atoms = atomsIn(join(dir, 'gun.sqlite'))
  const made = gunOn(await lib.gun(), { crypto: globalThis.crypto, TextEncoder, TextDecoder }, atoms, {
      serves: true,
      WebSocket: false,
    }),
    { gun, SEA } = made,
    { mesh } = gun._.opt
  lib.every().catch(e => console.error(`The libraries for the page could not be fetched: ${e.message}`))
  // Names of your own under which this computer is reached, such as one in a private network, stand in names.txt, one in a line with its port.
  const names = existsSync(join(dir, 'names.txt'))
    ? readFileSync(join(dir, 'names.txt'), 'utf8')
        .split('\n')
        .map(l => l.trim().toLowerCase())
        .filter(l => l && l[0] !== '#')
    : []

  /** The key with which agents write, and what they see of the boards. */
  let mine,
    looked = 0
  const key = join(dir, 'key.json')
  /** Nothing is said about a graph before all of it has been heard. */
  const heard = async g => {
    if (atoms.read(g.soul('boards')).length) await until(g.ready, g.news, 4000)
    if (g === mine) {
      looked = 0
      boards()
    }
  }
  const enter = pair => {
    mine?.close()
    const g = (mine = graph({ ...made, pair }))
    g.there = heard(g)
    return g
  }
  // Every project of T3 Code has a board, whether something is on it or not. One that somebody took away stays away, and a name somebody gave it stays.
  const boards = () => {
    if (!mine || Date.now() - looked < 5000) return
    looked = Date.now()
    for (const p of projects()) {
      const b = mine.boards.get(p.id)
      if (!b && mine.dropped(p.id)) continue
      const name = b?.named || b?.share ? b.name : p.name
      if (b?.name !== name || b.folder !== p.folder) void mine.board({ ...p, name })
    }
  }
  const keep = pair => {
    if (mine && mine.pair.pub !== pair.pub) renameSync(key, join(dir, `key-${mine.pair.pub.slice(0, 8)}.json`))
    writeFileSync(key, JSON.stringify(pair), { mode: 0o600 })
  }
  if (existsSync(key)) await enter(JSON.parse(readFileSync(key, 'utf8'))).there

  const here = q => [`127.0.0.1:${at()}`, `localhost:${at()}`].includes((q.headers.host ?? '').toLowerCase())
  /** Nobody gets an answer who comes over another name or from another page: a web page open in the same browser could otherwise ask as well. */
  const welcome = q => {
    const host = (q.headers.host ?? '').toLowerCase(),
      from = q.headers.origin
    return (
      (here(q) || names.includes(host)) &&
      (!from || from.replace(/^https?:\/\//, '').toLowerCase() === host) &&
      q.headers['sec-fetch-site'] !== 'cross-site'
    )
  }
  /** The page, with a sign that it came from a peer. */
  const page = () => file('index.html').replace('<html', `<html data-peer${process.env.RELAY ? ` data-relay="${RELAY}"` : ''}`)
  const rules = (page, host) => {
    const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(page)[1]
    return `default-src 'none'; script-src 'self' 'unsafe-eval' 'sha256-${createHash('sha256').update(map).digest('base64')}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; manifest-src 'self'; connect-src 'self' ws://${host} wss://${host} ${RELAY} ${RELAY.replace(/^http/, 'ws')}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
  }
  const server = createServer(async (q, r) => {
    const send = (status, type, what, more = {}) => {
        r.writeHead(status, {
          'content-type': type,
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'cache-control': 'no-store',
          'cross-origin-resource-policy': 'same-origin',
          ...more,
        })
        r.end(what)
      },
      json = (o, status = 200) => send(status, 'application/json', JSON.stringify(o))
    try {
      if (!welcome(q)) return send(403, 'text/plain', 'Not from here')
      const url = q.url.replace(/^\/+/, '/'),
        path = url.split('?')[0]
      if (q.method === 'GET' || q.method === 'HEAD') {
        const whole = () => {
          const p = page()
          return send(200, 'text/html; charset=utf-8', p, { 'content-security-policy': rules(p, q.headers.host) })
        }
        if (path === '/') return whole()
        if (typeOf(path)) return send(200, typeOf(path), path.startsWith('/icons/') ? readFileSync(join(ROOT, path)) : file(path))
        // Whether agents are in: only that, and to nobody the key itself.
        if (path === '/about') return json({ pub: mine?.pair.pub, here: here(q), names })
        if (/^\/have\/[\w.-]{20,120}$/.test(path)) return json(atoms.states(path.slice(6)))
        const b = await lib.read(decodeURI(url))
        if (b)
          return send(200, path.endsWith('.woff2') ? 'font/woff2' : 'text/javascript; charset=utf-8', b, {
            'cache-control': 'private, max-age=604800',
          })
        // A place on a board, written as a path: the page itself finds its way there.
        if (q.headers['sec-fetch-mode'] === 'navigate' && !path.includes('.')) return whole()
        return send(404, 'text/plain', 'Nothing here')
      }
      if (q.method !== 'POST') return send(405, 'text/plain', 'No')
      if (!q.headers['content-type']?.startsWith('application/json')) return send(415, 'text/plain', 'JSON')
      if (path !== '/mcp' && path !== '/key') return send(404, 'text/plain', 'Nothing here')
      // Both are doors to the key, so they are open on this computer only.
      if (!here(q)) return send(403, 'text/plain', 'Only on the computer itself')
      const is = JSON.parse(await body(q))
      if (path === '/key') {
        if (is.off) {
          if (existsSync(key)) renameSync(key, join(dir, `key-${mine.pair.pub.slice(0, 8)}.json`))
          mine?.close()
          mine = undefined
          return json({})
        }
        const pair = Object.fromEntries(PARTS.map(k => [k, is[k]]))
        if (
          !Object.values(pair).every(v => typeof v === 'string' && /^[\w.-]{40,100}$/.test(v)) ||
          (await SEA.verify(await SEA.sign('me', pair), pair.pub)) !== 'me'
        )
          return json({ error: 'That is no key' }, 400)
        const other = mine?.pair.pub !== pair.pub
        keep(pair)
        if (other) await enter(pair).there
        return json({ pub: pair.pub })
      }
      const l = Array.isArray(is) ? is : [is]
      // An agent that was given a link needs nobody's key but one of its own.
      if (!mine && l.some(m => joinOf(m?.params?.arguments?.board))) {
        const pair = Object.fromEntries(Object.entries(await SEA.pair({ pq: false })).filter(([k]) => PARTS.includes(k)))
        keep(pair)
        enter(pair)
      }
      await mine?.there
      boards()
      const folder = typeof q.headers['x-folder'] === 'string' ? decodeURIComponent(q.headers['x-folder']) : undefined,
        out = (await Promise.all(l.map(m => mcp(mine, m, folder)))).filter(Boolean)
      return out.length ? json(Array.isArray(is) ? out : out[0]) : send(202, 'text/plain', '')
    } catch (e) {
      if (r.headersSent) r.end()
      else send(e instanceof SyntaxError ? 400 : 500, 'text/plain', 'That went wrong')
      console.error(new Date().toISOString(), e.message)
    }
  })
  const open = new Set()
  server.on('upgrade', (q, sock, first) => {
    if (!welcome(q) || q.url !== '/gun' || !q.headers['sec-websocket-key']) {
      sock.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    const peer = {}
    peer.wire = socket(q, sock, first, {
      hear: s => mesh.hear(s, peer),
      gone: () => {
        open.delete(peer.wire)
        mesh.bye(peer)
      },
    })
    open.add(peer.wire)
    mesh.hi(peer)
  })
  const at = () => server.address()?.port ?? port
  await new Promise((ok, no) => {
    server.once('error', no)
    server.listen(port, '127.0.0.1', ok)
  })
  const often = setInterval(() => void mine?.there.then(boards), 30_000)
  often.unref()
  return {
    ...made,
    port: at(),
    graph: () => mine,
    enter,
    async close() {
      clearInterval(often)
      await mine?.done()
      mine?.close()
      for (const w of open) w.close()
      server.closeAllConnections()
      await new Promise(ok => server.close(ok))
      atoms.close()
    },
  }
}

export { ROOT, serve }
