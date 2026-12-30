// A shared board lies at a relay, sealed. The relay lets people in or keeps them out, and passes on what it cannot read.
//
// A link is https://…/#join=<room>.<secret>. What stands behind the # never goes to a server. Two things are made of the secret:
// the key that opens the door of the relay, which knows only a hash of it, and the one that opens the box in which the board's own keys lie.

const SITE = 'https://ariob.org',
  RELAY = 'https://relay.pillcrow.app'
/** Somebody can use a relay of their own. */
const at = globalThis.process?.env?.RELAY || globalThis.document?.documentElement.dataset.relay || RELAY

const letters = b =>
  btoa(String.fromCharCode(...b))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
const chance = n => letters(crypto.getRandomValues(new Uint8Array(n)))
const sum = async s => letters(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))

const newRoom = () => ({ room: chance(12), key: chance(18) }),
  newSecret = () => chance(18)
const doorOf = secret => sum('door ' + secret),
  boxOf = secret => 'box ' + secret
const linkOf = (room, secret) => `${SITE}/#join=${room}.${secret}`
const joinOf = s => {
  const m = /#join=([\w-]{16})\.([\w-]{24})(?![\w-])/.exec(s ?? '')
  return m ? { room: m[1], secret: m[2] } : undefined
}
/** The room in which somebody's own boards lie, so that all their devices have them. It follows from their key. */
const ownRoom = async pair => ({ room: (await sum('room ' + pair.priv)).slice(0, 16), key: await sum('door ' + pair.priv) })

/** Asks the relay something. shut: this key opens nothing there any more. */
async function ask(how, { room, key }, path = '', what) {
  const r = await fetch(`${at}/r/${room}${path}`, {
    method: how,
    headers: { authorization: 'Bearer ' + key, ...(what && { 'content-type': 'application/json' }) },
    body: what && JSON.stringify(what),
  }).catch(() => {
    throw new Error('No connection')
  })
  if (!r.ok && (await r.json().catch(() => {}))?.shut)
    throw Object.assign(new Error('This link does not open anything any more'), { shut: true })
  if (!r.ok) throw new Error(r.status === 429 ? 'Too often. Try again in a minute' : 'The relay does not answer')
  return r.json()
}

/** What is here and not there yet, in portions. there: when each thing was written over there. */
function lacking(mine, there, most = 5e5) {
  const out = []
  let put,
    size = most
  for (const { soul, key, val, state } of mine)
    if (!(there[`${soul} ${key}`] >= state)) {
      if (size >= most) {
        out.push((put = {}))
        size = 0
      }
      const n = (put[soul] ??= { _: { '#': soul, '>': {} } })
      n[key] = val
      n._['>'][key] = state
      size += 200 + (val?.length ?? 0)
    }
  return out
}
/** Hands over what was written while nobody was there to take it. */
async function handOver(root, atoms, pub, there, peer) {
  for (const put of lacking(await atoms.mine(pub), there)) root.opt.mesh.say({ '#': String.random(9), put }, peer)
}

/**
 * The line to a room. It opens again by itself for as long as it is wanted.
 * who: what one is called there, a word that says nothing. here([...]): who else is there just now.
 * on(true or false): whether it stands. holds(there): when each thing that lies there was written, once it is known.
 * shut(): the key does not open the door any more.
 */
function line({ gun, atoms, pub, door, who, here, on, holds, shut }) {
  const root = gun._,
    { mesh } = root.opt
  let now,
    timer,
    tries = 0,
    over = false
  const later = () => {
    clearTimeout(timer)
    if (!over) timer = setTimeout(open, Math.min(30_000, 700 * 2 ** tries++))
    timer?.unref?.()
  }
  const open = () => {
    clearTimeout(timer)
    if (over || now) return
    const { room, key } = door(),
      wire = new WebSocket(`${at.replace(/^http/, 'ws')}/r/${room}/live`, ['graph', key, ...(who ? [who] : [])]),
      peer = { wire: { send: s => wire.send(s) } }
    let alive = true,
      stood = false,
      beat
    const gone = async code => {
      if (now !== me) return
      now = undefined
      clearInterval(beat)
      wire.onclose = wire.onmessage = wire.onopen = wire.onerror = null
      try {
        wire.close()
      } catch {}
      if (stood) {
        mesh.bye(peer)
        on?.(false)
      }
      if (over) return
      // A door that does not open can be shut for good, or there is only no connection.
      if (
        code === 4001 ||
        (!stood &&
          (await ask('GET', door()).then(
            () => false,
            e => e.shut,
          )))
      ) {
        over = true
        shut?.()
      } else later()
    }
    // Whoever says nothing any more is not there any more, whatever the browser thinks.
    const look = ms => {
      alive = false
      try {
        wire.send('[]')
      } catch {
        void gone()
        return
      }
      setTimeout(() => {
        if (!alive) void gone()
      }, ms)
    }
    const me = (now = {
      gone,
      look: () => {
        if (stood) look(4000)
      },
    })
    wire.onopen = () => {
      stood = true
      tries = 0
      mesh.hi(peer)
      on?.(true)
      beat = setInterval(() => look(15_000), 40_000)
      beat.unref?.()
      const compare = () =>
        ask('GET', door(), '/have').then(
          there => {
            holds?.(there)
            return handOver(root, atoms, pub, there, peer)
          },
          () => setTimeout(() => now === me && void compare(), 5000).unref?.(),
        )
      void compare()
    }
    wire.onmessage = e => {
      alive = true
      if (e.data.startsWith('{"here":')) here?.(JSON.parse(e.data).here)
      else if (e.data !== '[]') mesh.hear(e.data, peer)
    }
    wire.onclose = e => void gone(e.code)
    wire.onerror = () => {}
  }
  open()
  return {
    /** Somebody looks at the page again, or is online again. */
    wake() {
      if (now) now.look()
      else {
        tries = 0
        open()
      }
    },
    close() {
      over = true
      clearTimeout(timer)
      void now?.gone()
    },
    /** Everything that is here is there as well. */
    async settled(ms = 20_000) {
      for (const end = Date.now() + ms; Date.now() < end; await new Promise(ok => setTimeout(ok, 150)))
        if (!lacking(await atoms.mine(pub), await ask('GET', door(), '/have').catch(() => ({}))).length) return true
      return false
    },
  }
}

export { SITE, at, sum, chance, newRoom, newSecret, doorOf, boxOf, linkOf, joinOf, ownRoom, ask, handOver, line }
