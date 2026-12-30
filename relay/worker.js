// The relay for shared boards. Each board has a room of its own: one Durable Object with one SQLite file, and stock GUN and SEA on top of it.
//
// It lets people in or keeps them out, keeps what is written and passes it on at once. It cannot read any of it: everything is sealed with the
// board's own key, which it never sees. It knows of each link only a hash and a sealed box that only the link itself opens.
//
//   PUT    /r/<room>              { pub }              a new room. Whoever makes it brings the key that rules over it
//   DELETE /r/<room>                                   the room and all that is in it (its owner)
//   GET    /r/<room>                                   { pub, box } for a link, { pub } for the owner
//   GET    /r/<room>/links                             the links there are (its owner)
//   POST   /r/<room>/links        { id, box, mine }    one more: id is the hash of its key (its owner)
//   DELETE /r/<room>/links/<id>                        taken back. Whoever is in with it is out at once (its owner)
//   GET    /r/<room>/have                              when each thing was written
//   GET    /r/<room>/live                              the WebSocket on which GUN speaks. The key is its second protocol,
//                                                      and the third a word for whoever comes. All who are there are told { here: [these words] }
import { gunOn, range } from '../src/store.js'
import { code } from './out/gun.js'

const MOST = 16e6,
  FULL = 250e6,
  LINKS = 200,
  PIECE = 5e5
const word = /^[\w-]{16,64}$/,
  pubs = /^[\w-]{40,46}\.[\w-]{40,46}$/
const OPEN = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, PUT, POST, DELETE',
  'access-control-max-age': '86400',
}
const say = (what, status = 200) => Response.json(what, { status, headers: { ...OPEN, 'cache-control': 'no-store' } }),
  no = (status, error) => say({ error }, status),
  // Only this says that a link is of no use any more. Anything else in between, a server that is just being changed, say, does not.
  shut = (status, error) => say({ error, shut: true }, status)
const sum = async s =>
  btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
const keyOf = q => {
  const k = q.headers.get('upgrade')
    ? q.headers.get('sec-websocket-protocol')?.split(',')[1]?.trim()
    : q.headers.get('authorization')?.replace(/^Bearer /, '')
  return k && word.test(k) ? k : undefined
}

export default {
  async fetch(q, env) {
    if (q.method === 'OPTIONS') return new Response(null, { status: 204, headers: OPEN })
    const { pathname } = new URL(q.url),
      room = /^\/r\/([\w-]{16})(\/|$)/.exec(pathname)?.[1]
    if (!room)
      return pathname === '/'
        ? new Response('A relay for shared boards. It passes on what it cannot read.\n')
        : no(404, 'Nothing here')
    const from = q.headers.get('cf-connecting-ip') ?? 'here'
    if (!(await env.ASKS.limit({ key: from })).success || (q.method === 'PUT' && !(await env.MAKES.limit({ key: from })).success))
      return no(429, 'Too often')
    if (!keyOf(q)) return no(403, 'No key')
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(q)
  },
}

/** What GUN keeps, in SQLite. A row may hold two megabytes, a picture is larger now and then: it lies there in pieces. */
const atomsIn = storage => {
  const { sql } = storage,
    all = (...q) => sql.exec(...q).toArray()
  return {
    put(soul, key, val, state) {
      const was = all('select state from atoms where soul=? and key=? and part=0', soul, key)[0]
      if (was && was.state > state) return
      const s = JSON.stringify(val),
        pieces = Array.from({ length: Math.max(1, Math.ceil(s.length / PIECE)) }, (_, n) => s.slice(n * PIECE, (n + 1) * PIECE))
      storage.transactionSync(() => {
        if (was) sql.exec('delete from atoms where soul=? and key=? and part>0', soul, key)
        pieces.forEach((p, n) => sql.exec('insert or replace into atoms values (?,?,?,?,?)', soul, key, n, p, state))
      })
    },
    read(soul, at) {
      const [a, b] = typeof at === 'string' ? [at, at] : range(at)
      const whole = all(
        'select key, part, val, state from atoms where soul=? and key>=? and key<=? order by key, part',
        soul,
        a,
        b,
      ).reduce((l, r) => {
        if (r.part) l.at(-1).val += r.val
        else l.push({ ...r })
        return l
      }, [])
      return whole.map(({ key, val, state }) => ({ key, state, val: JSON.parse(val) }))
    },
    states: () =>
      Object.fromEntries(all('select soul, key, state from atoms where part=0').map(r => [`${r.soul} ${r.key}`, r.state])),
  }
}

/** Is this for GUN? Only this board, and nothing that says it was written days from now. Whether it is signed SEA looks at. */
const fits = (pub, m) => {
  const mine = soul => typeof soul === 'string' && soul.length < 300 && soul.startsWith(`~${pub}/`)
  if (!m || typeof m !== 'object') return false
  if (m.dam) return m.dam === '?'
  if (!m.put) return mine(m.get?.['#'])
  return (
    typeof m.put === 'object' &&
    Object.entries(m.put).every(
      ([soul, n]) =>
        mine(soul) &&
        n?._?.['#'] === soul &&
        Object.entries(n._['>'] ?? {}).every(([k, t]) => k.length < 200 && t < Date.now() + 864e5),
    )
  )
}

/** One room. Cloudflare calls it with new. What it gives back is what it answers with, and there is nothing else to it. */
export function Room(ctx) {
  const { sql } = ctx.storage,
    all = (...q) => sql.exec(...q).toArray(),
    peers = new Map()
  let is
  // Whoever asks whether the line still stands gets an answer without waking anybody.
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('[]', '[]'))

  const peerOf = ws => {
    if (!peers.has(ws)) {
      const p = { id: ws.deserializeAttachment().id, wire: { send: s => ws.send(s) } }
      peers.set(ws, p)
      is.mesh.hi(p)
    }
    return peers.get(ws)
  }
  /** Tells everybody who is there. */
  const tell = not => {
    const l = ctx.getWebSockets().filter(ws => ws !== not && ws.readyState === 1),
      here = JSON.stringify({ here: [...new Set(l.map(ws => ws.deserializeAttachment().who).filter(Boolean))] })
    for (const ws of l) if (ws.deserializeAttachment().who) ws.send(here)
  }
  const gone = ws => {
      const p = peers.get(ws)
      if (p) {
        peers.delete(ws)
        is?.mesh.bye(p)
      }
    },
    left = ws => {
      gone(ws)
      tell(ws)
    }
  const out = (l, why) => {
    for (const ws of l) {
      gone(ws)
      ws.close(4001, why)
    }
    tell()
  }
  const begin = () => {
    const atoms = atomsIn(ctx.storage)
    is = {
      ...all('select pub, owner from room')[0],
      atoms,
      mesh: gunOn(code, { crypto, TextEncoder, TextDecoder }, atoms, { serves: true, WebSocket: false }).gun._.opt.mesh,
    }
    ctx.getWebSockets().forEach(peerOf)
  }
  if (all("select 1 from sqlite_master where name='room'").length) begin()

  /** What can be asked: by whoever owns the room, or by everyone who has a link. */
  const EVERYONE = {
    'GET live'({ q, hash, link }) {
      if (q.headers.get('upgrade')?.toLowerCase() !== 'websocket') return no(426, 'A WebSocket')
      const [there, here] = Object.values(new WebSocketPair()),
        who = q.headers.get('sec-websocket-protocol').split(',')[2]?.trim()
      here.serializeAttachment({ id: crypto.randomUUID(), who: who && word.test(who) ? who : undefined })
      if (link) sql.exec('update links set seen=? where id=?', Date.now(), hash)
      ctx.acceptWebSocket(here, [hash])
      peerOf(here)
      tell()
      return new Response(null, { status: 101, webSocket: there, headers: { 'sec-websocket-protocol': 'graph' } })
    },
    'GET have': () => say(is.atoms.states()),
    'GET ': ({ link }) => say({ pub: is.pub, box: link?.box }),
  }
  const OWNER = {
    async 'DELETE '() {
      out(ctx.getWebSockets(), 'Not shared any more')
      is = undefined
      await ctx.storage.deleteAll()
      return say({})
    },
    'GET links': () =>
      say(all('select id, mine, at, seen from links order by at').map(l => ({ ...l, here: ctx.getWebSockets(l.id).length }))),
    async 'POST links'({ q }) {
      const { id, box, mine } = await q.json().catch(() => ({}))
      if (![id, box, mine].every(s => typeof s === 'string' && s.length < 4000) || !word.test(id)) return no(400, 'id, box, mine')
      if (all('select count(*) n from links')[0].n >= LINKS) return no(400, 'So many links are enough')
      sql.exec('insert into links values (?,?,?,?,null)', id, box, mine, Date.now())
      return say({})
    },
    'DELETE links'({ id }) {
      if (!id) return no(404, 'Nothing here')
      sql.exec('delete from links where id=?', id)
      out(ctx.getWebSockets(id), 'Taken back')
      return say({})
    },
  }
  const make = async (q, hash) => {
    const { pub } = await q.json().catch(() => ({}))
    if (typeof pub !== 'string' || !pubs.test(pub)) return no(400, 'pub is missing')
    if (is) return is.owner === hash && is.pub === pub ? say({}) : no(403, 'Taken')
    sql.exec(
      'create table room (pub text, owner text); create table links (id text primary key, box text, mine text, at real, seen real); create table atoms (soul text, key text, part integer, val text, state real, primary key (soul, key, part)) without rowid',
    )
    sql.exec('insert into room values (?,?)', pub, hash)
    begin()
    return say({})
  }

  return {
    async fetch(q) {
      const [what = '', id] = new URL(q.url).pathname.split('/').slice(3),
        hash = await sum(keyOf(q))
      if (q.method === 'PUT' && !what) return make(q, hash)
      if (!is) return shut(404, 'Nothing here')
      const owner = is.owner === hash,
        link = owner ? undefined : all('select id, box from links where id=?', hash)[0],
        name = `${q.method} ${what}`
      if (!owner && !link) return shut(403, 'Not any more')
      if (Object.hasOwn(EVERYONE, name)) return EVERYONE[name]({ q, hash, link })
      return Object.hasOwn(OWNER, name)
        ? owner
          ? OWNER[name]({ q, id })
          : no(403, 'Only whoever shares it')
        : no(404, 'Nothing here')
    },
    webSocketMessage(ws, raw) {
      if (!is) {
        ws.close(4001, 'Not shared any more')
        return
      }
      if (typeof raw !== 'string' || raw.length > MOST) {
        ws.close(1009, 'Too large')
        return
      }
      let said
      try {
        said = JSON.parse(raw)
      } catch {
        return
      }
      const p = peerOf(ws)
      for (const m of [said].flat().filter(m => fits(is.pub, m))) {
        if (m.put && sql.databaseSize > FULL)
          ws.send(JSON.stringify({ '#': crypto.randomUUID().slice(0, 9), '@': m['#'], err: 'Full' }))
        else is.mesh.hear(m, p)
      }
    },
    webSocketClose: left,
    webSocketError: left,
  }
}
