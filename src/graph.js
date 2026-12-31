// What is on the boards, how it lies in GUN, and all that can be done with it.
//
// Everything lies under ~<public key>/, so SEA lets nobody write there who has not the private one. What is said is sealed with it as well.
//
//   boards         '<board>' → b/<board>
//   b/<board>      is: sealed { name, folder, at, share }
//   me             is: sealed { name }                       what one is called on boards that several share
//   on/<board>     '<paper>' → p/<paper>                     all that is on a board, however deep it lies
//   p/<paper>      text: sealed { t: Markdown }              is: sealed { board, in, as, by, at, changed, x, y, ... }
//   in/<paper>     '|<other>' → p/<other>                    what lies in it. in/<board>: what lies on the board itself
//   to/<paper>     '<other>' → p/<other>                     where it leads: over a line, or over a name in its text
//   from/<paper>   '<other>' → p/<other>                     what leads to it
//   pic/<picture>  is: sealed { d: a data: address }         named in a text as ![what it shows](pic:<picture>.<width>x<height>)
//
// A line is kept like a paper. It has two ends, a and b, and its text is what stands on it.
// in, to and from are there for walking with map and LEX. All that leads to a paper, in plain GUN:
//   gun.get('~' + pub + '/from/k3f9a2').map().once(paper => ...)
//
// A board that is shared has a pair of keys of its own, and lies in the same way under those. There it is called 'board', and
//   who            '<person>': sealed { name, link }         is who has come, and over which link
//
// The program is a circle. What is heard and what is done become `changes`, one after the other. `state` is what all changes so far come to,
// everything one sees follows from `state`, and at the edge a place seals what was changed and hands it to GUN, which tells the others.

import { derive, gather, map, scan, stream } from './flow.js'
import { cleanName, randomName } from './names.js'
import { ask, boxOf, chance, doorOf, joinOf, line, linkOf, newRoom, newSecret, ownRoom, sum } from './relay.js'
import { range } from './store.js'
import { beyond, clean, gist, nameOf, plain, refsOf, sentence, tagsOf } from './words.js'

const FIELDS = ['board', 'in', 'as', 'by', 'at', 'changed', 'x', 'y', 'ox', 'oy', 's', 'c', 'm', 'a', 'b', 'maybe', 'gone']
/** What can be stuck on something. It is kept as m. */
const STICKERS = ['heart', 'star', 'flower', 'bolt', 'tick', 'question']
const newId = () => {
  let s
  do s = Math.random().toString(36).slice(2, 8)
  while (!/^[a-z][a-z0-9]{5}$/.test(s))
  return s
}
const pause = ms => new Promise(ok => setTimeout(ok, ms))

/* ---- what is so, and what follows from it ---- */
const NOTHING = {
  boards: new Map(),
  papers: new Map(),
  listed: new Map(),
  who: new Map(),
  me: '',
  all: undefined,
  none: new Set(),
}
const having = (m, k, v) => new Map(m).set(k, v),
  without = (m, ...l) => new Map([...m].filter(([k]) => !l.includes(k)))
const STEPS = {
  paper: (s, { paper }) => ({ ...s, papers: having(s.papers, paper.id, paper) }),
  board: (s, { board }) => ({ ...s, boards: having(s.boards, board.id, board) }),
  /** Which papers are said to be on a board, and by whom: by the room it lies in, or by the own graph. */
  listed: (s, { id, ids, room }) => ({ ...s, listed: having(s.listed, id, { ids, room }) }),
  me: (s, { name }) => ({ ...s, me: name }),
  person: (s, { room, person }) => ({ ...s, who: having(s.who, room, having(s.who.get(room) ?? new Map(), person.id, person)) }),
  boards: (s, { ids, none }) => ({ ...s, all: ids, none: new Set(none) }),
  left: (s, { id }) => ({
    ...s,
    boards: without(s.boards, id),
    listed: without(s.listed, id),
    papers: new Map([...s.papers].filter(([, p]) => p.board !== id)),
  }),
  nothing: s => ({ ...s }),
}
const step = (s, change) => STEPS[change.is](s, change)

const roomOf = (s, board) => s.boards.get(board)?.share?.room
/** On a shared board others write too. Nothing there can lie in something that is on another board, or be joined with it. */
const strange = (s, p) => !!roomOf(s, p.board) && [p.in, p.a, p.b].some(id => id && s.papers.get(id)?.board !== p.board)
/** A paper is there as long as all it lies in is there, and a line as long as both of its ends are. */
function alive(s, p) {
  if (p?.a) return !p.gone && !strange(s, p) && alive(s, s.papers.get(p.a)) && alive(s, s.papers.get(p.b))
  for (let n = 0; p && !p.gone && !strange(s, p) && n < 99; n++) {
    if (!p.in) return true
    p = s.papers.get(p.in)
  }
  return false
}
/** All that is there, by what it lies in. */
function shelfOf(s) {
  const kids = new Map(),
    from = new Map(),
    lines = [],
    ends = new Map(),
    put = (m, k, v) => {
      const l = m.get(k)
      if (l) l.push(v)
      else m.set(k, [v])
    }
  for (const p of [...s.papers.values()].sort((a, b) => a.at - b.at)) {
    if (!alive(s, p)) continue
    if (p.a) {
      lines.push(p)
      put(ends, p.a, p)
      put(ends, p.b, p)
    } else {
      put(kids, p.in ?? p.board, p)
      for (const to of refsOf(p.text)) put(from, to, p)
    }
  }
  return { kids, from, lines, ends }
}
/** Has everything come that is said to be on a board? */
const whole = (s, board) => {
  const l = s.listed.get(board)
  return s.boards.has(board) && !!l && l.room === roomOf(s, board) && [...l.ids].every(id => s.papers.has(id))
}
/** The papers one has gone into to get there, the last one being the paper itself. */
const trail = (s, id) => {
  const out = []
  for (let p = s.papers.get(id); p && out.length < 99; p = p.in && s.papers.get(p.in)) out.unshift(p)
  return out
}
/** Does one lead to the other, over a line or over a name in its text? */
const leads = (s, x, y) => {
  const p = s.papers.get(x)
  return (p && !p.gone && refsOf(p.text).includes(y)) || [...s.papers.values()].some(l => l.a === x && l.b === y && !l.gone)
}

/* ---- what goes to GUN and comes from it ---- */
const rows = n => Object.entries(n ?? {}).filter(([k]) => k !== '_')
/** A value as it was before SEA put its signature to it: { ':': the value, '~': the signature }. */
const unsigned = v => {
  if (typeof v !== 'string' || v[0] !== '{') return v
  try {
    const o = JSON.parse(v)
    return ':' in o ? o[':'] : v
  } catch {
    return v
  }
}
/** Enough of something sealed to tell it from another. */
const markOf = v => (typeof v === 'string' ? /"ct":"([^"]{1,60})/.exec(v)?.[1] : String(v?.ct ?? '').slice(0, 60))
const number = v => (Number.isFinite(v) ? v : undefined),
  word = v => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : undefined)
/** What came from others is taken only as far as it makes sense. */
const sound = p => ({
  ...p,
  in: word(p.in),
  a: word(p.a),
  b: word(p.b),
  as: '',
  by: p.by === 'agent' ? 'agent' : 'owner',
  at: number(p.at) ?? 0,
  changed: number(p.changed) ?? 0,
  x: number(p.x),
  y: number(p.y),
  ox: number(p.ox),
  oy: number(p.oy),
  s: number(p.s) && Math.min(6, Math.max(0.1, p.s)),
  c: Number.isInteger(p.c) && p.c >= 0 && p.c < 10 ? p.c : undefined,
  m: STICKERS.includes(p.m) ? p.m : undefined,
  maybe: p.maybe ? true : undefined,
  gone: p.gone ? true : undefined,
})

/**
 * Where papers lie: the own graph, or, with board, one board that several share. Everything in a place is under one key.
 * It hears GUN and tells what has changed, and it seals what was changed here and gives it to GUN.
 */
function place({ gun, SEA, atoms, pair, board: only, room }, { state, tell, drawn }) {
  const root = gun._,
    soul = path => `~${pair.pub}/${path}`,
    node = path => gun.get(soul(path)),
    link = path => ({ '#': soul(path) })
  const seal = what => SEA.encrypt(what, pair),
    unseal = what => SEA.decrypt(what, pair)
  const marks = new Map(),
    watched = new Set(),
    sending = new Map(),
    busy = new Set(),
    writing = new Map(),
    halves = new Map(),
    pics = new Set()
  const called = board => (only ? 'board' : board)
  const keep = p => {
    busy.add(p)
    p.catch(() => {}).finally(() => busy.delete(p))
    return p
  }

  /** Asks GUN for a stretch of keys under a node, in LEX. */
  const asked = (path, lex) =>
    new Promise(ok => {
      const done = put => {
          clearTimeout(late)
          ok(rows(put?.[soul(path)]))
        },
        late = setTimeout(done, 1500)
      const id = root.ask(m => {
        if (m.put || root.opt.serves) done(m.put)
      })
      root.on('in', { '#': id, get: { '#': soul(path), '.': lex }, $: root.$ })
    })
  const sent = (path, value) => {
    // Another device can write the same a moment later. Then GUN says nothing about ours. What it holds and what is stored are the same all the same.
    const same = async () => {
      const l = new Map(await asked(path)),
        n = root.graph[soul(path)]
      return Object.keys(value).every(k => l.has(k) && (n?.[k] === undefined || n[k] === l.get(k)))
    }
    return new Promise((ok, no) => {
      const end = e => {
          clearInterval(look)
          if (e) no(new Error(String(e)))
          else ok()
        },
        look = setInterval(async () => {
          if (await same()) end()
        }, 500)
      node(path).put(value, async a => end(a.err && !(a.lack && (await same())) ? a.err : undefined))
    })
  }
  /** Under one name everything is written one after the other, and what comes meanwhile goes together: two that write the same key at once could pass each other. */
  const put = (path, value) => {
    const was = sending.get(path)
    if (was) {
      Object.assign(was.next, value)
      return was.done
    }
    const w = { next: { ...value } }
    sending.set(path, w)
    return (w.done = keep(
      (async () => {
        try {
          while (Object.keys(w.next).length) {
            const v = w.next
            w.next = {}
            await sent(path, v)
          }
        } finally {
          sending.delete(path)
        }
      })(),
    ))
  }

  /* ---- hearing ---- */
  const watch = (path, go) => {
    if (watched.has(path)) return
    watched.add(path)
    node(path).on(n => go(n))
  }
  /** Opens what is sealed, if it is not what was there already. */
  const fresh = async (key, sealed) => {
    if (!sealed) return
    const mark = markOf(sealed)
    if (marks.get(key) === mark) return
    marks.set(key, mark)
    const is = await unseal(sealed)
    return marks.get(key) === mark ? is : undefined
  }
  const listen = id => watch('p/' + id, n => void heard(id, n))
  const heard = async (id, n) => {
    // While one writes oneself nothing else is let in: what comes back then is only an echo.
    const w = writing.get(id)
    if (w) {
      w.later = n
      return
    }
    const [text, is] = await Promise.all([fresh(id + '/text', n.text), fresh(id + '/is', n.is)])
    if (writing.has(id) || (!text && !is)) return
    const s = state(),
      old = s.papers.get(id) ?? halves.get(id) ?? { id }
    if (only && old.board && old.board !== only) return
    let now = {
      ...old,
      ...(is && Object.fromEntries(FIELDS.map(k => [k, is[k]]))),
      ...(text && { text: only ? String(text.t ?? '') : text.t }),
    }
    if (only && is) now = { ...sound(now), board: only }
    // What lay here before the board was shared is only what is left of it.
    if (!only && roomOf(s, now.board)) return
    if (now.text === undefined || now.board === undefined) {
      halves.set(id, now)
      return
    }
    halves.delete(id)
    tell({ is: 'paper', id, paper: now })
  }
  const list = (board, n) => {
    if (!only && roomOf(state(), board)) return
    const ids = new Set(
      rows(n)
        .filter(([id, to]) => to && word(id))
        .map(([id]) => id),
    )
    tell({ is: 'listed', id: board, ids, room })
    for (const id of ids) listen(id)
  }
  const listed = () => state().listed.get(only)?.room === room
  /** What lies at the relay. When there is no list of papers there, nobody has put any on the board yet. */
  const holds = there => {
    const at = soul('on/board') + ' '
    if (!listed() && !Object.keys(there).some(k => k.startsWith(at))) tell({ is: 'listed', id: only, ids: new Set(), room })
  }
  const watchBoard = board => {
    watch('b/' + called(board), async n => {
      const is = await fresh('b/' + board, n.is)
      if (!is) return
      const was = state().boards.get(board)
      if (only) {
        if (was) tell({ is: 'board', id: board, board: { ...was, name: String(is.name ?? was.name).slice(0, 200) } })
        return
      }
      // The name of a shared board is what stands in its room.
      tell({ is: 'board', id: board, board: { id: board, ...is, ...(is.share && was?.share && { name: was.name }) } })
      if (was?.share && !is.share) list(board, root.graph[soul('on/' + board)])
    })
    watch('on/' + called(board), n => list(board, n))
  }
  const hearWho = n => {
    for (const [id, sealed] of rows(n))
      if (word(id))
        void fresh('who/' + id, sealed).then(is => {
          if (is) tell({ is: 'person', room, person: { id, name: cleanName(is.name), link: String(is.link ?? '').slice(0, 64) } })
        })
  }
  /** Begins to listen: to the boards, to what is on them, and to each paper. */
  const open = () => {
    gun.user().auth(pair)
    if (only) {
      watchBoard(only)
      watch('who', hearWho)
      return
    }
    watch('me', async n => {
      const is = await fresh('me', n.is)
      if (is) tell({ is: 'me', name: cleanName(is.name) })
    })
    watch('boards', n => {
      tell({
        is: 'boards',
        ids: rows(n)
          .filter(([, to]) => to)
          .map(([id]) => id),
        none: rows(n)
          .filter(([, to]) => !to)
          .map(([id]) => id),
      })
      for (const [id, to] of rows(n))
        if (to) watchBoard(id)
        else if (state().boards.has(id)) forget(id)
    })
  }
  /** Lets go of a board, and of all that is on it. When it comes back it is heard from the beginning. */
  const forget = id => {
    const there = [...state().papers.values()].filter(p => p.board === id).map(p => p.id)
    for (const k of ['b/' + id, 'on/' + id, ...there.map(p => 'p/' + p)]) watched.delete(k)
    for (const k of ['b/' + id, ...there.flatMap(p => [p + '/text', p + '/is'])]) marks.delete(k)
    tell({ is: 'left', id })
  }

  /* ---- writing ---- */
  /** Seals and puts away what has changed, one after the other. What changes meanwhile is taken along. */
  const write = (id, ...parts) => {
    const was = writing.get(id)
    if (was) {
      for (const p of parts) was.parts.add(p)
      return was.done
    }
    const w = { parts: new Set(parts) }
    writing.set(id, w)
    return (w.done = keep(
      (async () => {
        try {
          while (w.parts.size) {
            const p = state().papers.get(id),
              l = [...w.parts],
              value = {}
            w.parts.clear()
            if (!p) break
            for (const k of l) {
              value[k] = await seal(
                k === 'text'
                  ? { t: p.text }
                  : Object.fromEntries(FIELDS.filter(f => p[f] != null).map(f => [f, f === 'board' ? called(p[f]) : p[f]])),
              )
              marks.set(`${id}/${k}`, markOf(value[k]))
            }
            if (only && l.includes('text')) takeAlong(p.text)
            await put('p/' + id, value)
          }
        } finally {
          writing.delete(id)
          if (w.later) void heard(id, w.later)
        }
      })(),
    ))
  }
  /** The ways one can walk: into it, out of it, and over the lines and names. */
  const edges = (old, now) => {
    const { id } = now,
      s = state(),
      here = link('p/' + id)
    const lies = p => (p && !p.gone && !p.a ? [`in/${p.in ?? called(p.board)}`, `${p.as ?? ''}|${id}`] : undefined),
      a = lies(old),
      b = lies(now)
    if (a?.join() !== b?.join()) {
      if (a) void put(a[0], { [a[1]]: null })
      if (b) void put(b[0], { [b[1]]: here })
    }
    if (!old?.gone !== !now.gone || !old) void put('on/' + called(now.board), { [id]: now.gone ? null : here })
    const ways = p =>
        !p || p.gone
          ? []
          : p.a
            ? [[p.a, p.b]]
            : refsOf(p.text)
                .filter(x => x !== id)
                .map(x => [id, x]),
      was = ways(old).map(String),
      is = ways(now).map(String)
    for (const w of new Set([...was, ...is]))
      if (was.includes(w) !== is.includes(w)) {
        const [x, y] = w.split(','),
          on = leads(s, x, y)
        void put('to/' + x, { [y]: on ? link('p/' + y) : null })
        void put('from/' + y, { [x]: on ? link('p/' + x) : null })
      }
  }
  const saveBoard = async ({ id, ...is }) => {
    const sealed = await seal(only ? { name: is.name, at: is.at } : is)
    marks.set('b/' + id, markOf(sealed))
    // The empty line says that nothing is on it, which is something else than not knowing yet.
    const known = only ? listed() : watched.has('on/' + called(id))
    await Promise.all([
      put('b/' + called(id), { is: sealed }),
      !only && put('boards', { [id]: link('b/' + id) }),
      !known && put('on/' + called(id), { '-': null }),
    ])
    watchBoard(id)
  }
  const saveMe = async name => put('me', { is: await seal({ name }) })
  const savePerson = async ({ id, name, link }) => put('who', { [id]: await seal({ name, link }) })
  const savePicture = (id, data) => {
    pics.add(id)
    void keep(seal({ d: data }).then(is => put('pic/' + id, { is })))
  }
  /** Pictures a text names that lie somewhere else come along. */
  const takeAlong = (text, all) => {
    for (const [, id] of text.matchAll(/\]\(pic:([a-z0-9]+)\./g))
      if (!pics.has(id)) {
        pics.add(id)
        void keep(
          (async () => {
            if (!all && (await asked('pic/' + id)).length) return
            const d = await Promise.race([drawn(id), pause(6000)])
            if (d) savePicture(id, d)
          })(),
        )
      }
  }
  /** Lays down here what lay in another place. */
  const fill = async (board, papers) => {
    await saveBoard(board)
    for (const p of papers) {
      listen(p.id)
      takeAlong(p.text, true)
      void write(p.id, 'text', 'is')
      edges(undefined, p)
    }
    await done()
  }
  const done = async () => {
    while (busy.size) await Promise.all([...busy])
  }

  /** Which pictures are waited for, and when a peer was last met. */
  const waited = new Map()
  let met = 0
  root.on('hi', function (peer) {
    met = Date.now()
    this.to.next(peer)
  })

  return {
    pair,
    soul,
    node,
    put,
    seal,
    unseal,
    asked,
    open,
    holds,
    listen,
    forget,
    write,
    edges,
    saveBoard,
    saveMe,
    savePerson,
    savePicture,
    fill,
    done,
    gun,
    atoms,
    left: () => [...writing.keys()].map(id => state().papers.get(id)).filter(Boolean),
    /** Waits for a picture, and gives back a way to stop. A picture never changes. Once it is here GUN forgets it, or it would fetch all of them anew whenever a phone wakes up. */
    draw(id, go) {
      let over = false,
        e
      waited.set(id, (waited.get(id) ?? 0) + 1)
      const stop = () => {
        if (over) return
        over = true
        e?.off()
        waited.set(id, waited.get(id) - 1)
        // Whenever a peer is there again GUN walks through all it listens to, and stumbles over what is gone by then. So it is let through first.
        const forget = () => {
          const left = met + 4000 - Date.now()
          if (left > 0) setTimeout(forget, left)
          else if (!waited.get(id)) {
            waited.delete(id)
            const s = soul('pic/' + id)
            delete root.next[s]
            delete root.graph[s]
          }
        }
        setTimeout(forget)
      }
      node('pic/' + id)
        .get('is')
        .on((v, _, __, eve) => {
          e = eve
          if (over) {
            eve.off()
            return
          }
          if (v)
            void unseal(v).then(o => {
              stop()
              if (typeof o?.d === 'string' && o.d.startsWith('data:image/')) go(o.d)
            })
        })
      return stop
    },
  }
}

/* ---- all of it ---- */
/** The boards of whoever has this pair of keys. more: another GUN beside the first one, for a shared board. Without it there are none. agent: it is one, and is called so. */
function graph({ gun, SEA, atoms, more, pair, agent }) {
  const changes = stream(),
    state = scan(step, NOTHING, changes),
    shelf = derive(shelfOf, state),
    pictures = new Map(),
    rooms = new Map(),
    lost = stream()
  /** Called a moment after something has changed, with the ids of the papers and boards. */
  const news = map(l => new Set(l.map(c => c.id).filter(Boolean)), gather(16, changes))
  const own = place({ gun, SEA, atoms, pair }, { state, tell: changes, drawn: id => picture(id) })
  let last = 0

  /** For each shared board one room is open, and none for any other. */
  const tend = ({ boards }) => {
    for (const [id, r] of rooms) {
      const share = boards.get(id)?.share
      if (share?.room !== r.share.room) {
        rooms.delete(id)
        r.line.close()
      } else if (share.key !== r.share.key) {
        r.share = share
        r.line.close()
        r.connect()
      }
    }
    if (more)
      for (const { id, share } of boards.values())
        if (share && !rooms.has(id)) {
          const g = more(),
            at = place(
              { gun: g, SEA, atoms, pair: share.pair, board: id, room: share.room },
              { state, tell: changes, drawn: id => picture(id) },
            )
          const r = {
            share,
            at,
            on: false,
            here: [],
            since: Date.now(),
            connect() {
              r.line = line({
                gun: g,
                atoms,
                pub: share.pair.pub,
                door: () => r.share,
                who: share.me,
                here: l => {
                  r.here = l.filter(word)
                  changes({ is: 'nothing' })
                },
                on: on => {
                  r.on = on
                  r.since = Date.now()
                  changes({ is: 'nothing' })
                  setTimeout(() => changes({ is: 'nothing' }), 4100)
                },
                holds: at.holds,
                shut: () => {
                  if (!r.share.own) {
                    const b = state().boards.get(id)
                    leave(id)
                    lost(b)
                  }
                },
              })
            },
          }
          rooms.set(id, r)
          at.open()
          r.connect()
          setTimeout(() => changes({ is: 'nothing' }), 4100).unref?.()
        }
  }
  {
    let boards
    state.on(() => {
      const s = state()
      if (s.boards !== boards) {
        boards = s.boards
        tend(s)
      }
    })
  }
  const placeOf = board => rooms.get(board)?.at ?? own,
    places = () => [own, ...[...rooms.values()].map(r => r.at)]

  /* ---- reading ---- */
  const papers = () => state().papers,
    boards = () => state().boards
  const must = id => {
    const p = papers().get(id)
    if (!p) throw new Error(`There is no paper "${id}"`)
    return p
  }
  const inside = id => shelf().kids.get(id) ?? [],
    at = id => shelf().ends.get(id) ?? []
  const joined = id => at(id).map(l => ({ paper: papers().get(l.a === id ? l.b : l.a), says: l.text, line: l }))
  /** Every word has to be there, a #tag as a tag. */
  const find = (words, board) => {
    const all = plain(words).split(/\s+/).filter(Boolean)
    if (!all.length) return []
    const hit = p => {
      const text = plain(p.text),
        tags = tagsOf(p.text).map(plain)
      return all.every(w => (w.length > 1 && w[0] === '#' ? tags.some(t => t.startsWith(w.slice(1))) : text.includes(w)))
    }
    const rank = p => {
      const n = plain(nameOf(p.text))
      return n.startsWith(all[0]) ? 0 : all.every(w => n.includes(w)) ? 1 : 2
    }
    return [...papers().values()]
      .filter(p => (board ? p.board === board : boards().has(p.board)) && !p.a && alive(state(), p) && hit(p))
      .sort((a, b) => rank(a) - rank(b) || b.changed - a.changed)
  }
  /** A whole board as Markdown, each paper under the one in which it lies, of each its beginning, and then the lines. With page all of that one, and what lies in it. */
  const outline = (board, page) => {
    const seen = new Set(),
      say = (p, deep) => {
        const pad = '  '.repeat(deep),
          text = p.id === page ? p.text : gist(p.text) + (beyond(p.text) ? `\n(${beyond(p.text)} more words)` : '')
        seen.add(p.id)
        return [
          `${pad}- \`${p.id}\` ${p.by === 'agent' ? '' : '[owner] '}${p.m ? `[${p.m}] ` : ''}${text
            .trim()
            .split('\n')
            .join('\n' + pad + '  ')}`,
          ...inside(p.id).flatMap(k => say(k, deep + 1)),
        ]
      }
    const out = page ? say(must(page), 0) : inside(board).flatMap(p => say(p, 0))
    const name = id => `${nameOf(papers().get(id).text) || 'A picture'} \`${id}\``,
      lines = shelf().lines.filter(l => (page ? seen.has(l.a) || seen.has(l.b) : seen.has(l.a)))
    return [
      ...out,
      ...(lines.length
        ? [
            '',
            'Lines:',
            ...lines.map(l => `- \`${l.id}\` ${name(l.a)} → ${name(l.b)}${l.text ? ': ' + l.text.replace(/\s+/g, ' ') : ''}`),
          ]
        : []),
    ].join('\n')
  }
  /** Asks GUN for a stretch of keys under a node, in LEX. Gives back what there is, whole. */
  const lex = async (path, lex, from = own) => {
    const [a, b] = range(lex)
    return (await from.asked(path, lex)).map(([k, v]) => [k, unsigned(v)]).filter(([k, v]) => v !== null && k >= a && k <= b)
  }
  /** Goes from paper to paper over the edges, one LEX after the other: "to", "up > in", "from > in". */
  const WAYS = {
    up: async p => (p.in ? [p.in] : []),
    in: async p => (await lex(`in/${p.id}`, undefined, placeOf(p.board))).map(([k]) => k.slice(k.indexOf('|') + 1)),
    to: async p => (await lex(`to/${p.id}`, undefined, placeOf(p.board))).map(([k]) => k),
    from: async p => (await lex(`from/${p.id}`, undefined, placeOf(p.board))).map(([k]) => k),
  }
  const follow = (id, way) =>
    way
      .toLowerCase()
      .split(/[>\s]+/)
      .filter(Boolean)
      .reduce(
        async (now, step) => {
          const here = await now
          if (!Object.hasOwn(WAYS, step)) throw new Error(`"${step}" is no way. There are: in, up, to, from`)
          return [...new Set((await Promise.all(here.map(p => WAYS[step](p)))).flat())]
            .map(x => papers().get(x))
            .filter(p => p && alive(state(), p))
        },
        Promise.resolve([must(id)]),
      )

  /* ---- writing ---- */
  const together = (...l) => {
    if (new Set(l.map(p => p.board)).size > 1) throw new Error('Both have to be on the same board')
  }
  /** A new paper. It is there at once, and put away behind one's back. */
  const add = ({ id, text, board, in: over, as = '', by = 'owner', ...rest }) => {
    if (over) board = must(over).board
    while (!id || papers().has(id)) id = newId()
    const now = (last = Math.max(Date.now(), last + 1)),
      p = { id, text: clean(text), board, in: over || undefined, as, by, at: now, changed: now, ...rest },
      to = placeOf(board)
    changes({ is: 'paper', id, paper: p })
    to.listen(id)
    void to.write(id, 'text', 'is')
    to.edges(undefined, p)
    return p
  }
  /** Gives back what was there before, so that it can be brought back. */
  const change = (id, part) => {
    const old = must(id),
      to = placeOf(old.board),
      given = part.text === undefined ? part : { ...part, text: clean(part.text) }
    const l = Object.entries(given).filter(([k, v]) => (old[k] ?? undefined) !== (v ?? undefined))
    if (!l.length) return {}
    const before = Object.fromEntries(l.map(([k]) => [k, old[k]])),
      now = {
        ...old,
        ...Object.fromEntries(l.map(([k, v]) => [k, v ?? undefined])),
        ...('text' in before && { changed: Date.now() }),
      }
    if ('in' in before && now.in) {
      together(old, must(now.in))
      if (trail(state(), now.in).some(p => p.id === id)) throw new Error('A paper cannot lie in itself')
    }
    changes({ is: 'paper', id, paper: now })
    void to.write(id, ...('text' in before || ('gone' in before && !now.gone) ? ['text', 'is'] : ['is']))
    to.edges(old, now)
    return before
  }
  const between = (a, b) => at(a).find(l => l.a === b || l.b === b)
  /** A line from one to another. Two that are joined already stay as they are. */
  const join = (a, b, text = '', by) => {
    together(must(a), must(b))
    if (a === b) throw new Error('A line needs two ends')
    return between(a, b) ?? add({ text, a, b, board: must(b).board, by })
  }
  /** Takes up again what was still being put away when the page was shut. */
  const again = p => {
    const old = papers().get(p.id)
    if (old && old.changed >= p.changed) return
    const to = placeOf(p.board)
    changes({ is: 'paper', id: p.id, paper: p })
    to.listen(p.id)
    void to.write(p.id, 'text', 'is')
    to.edges(old, p)
  }
  /** Something that was taken away is not listened to any more. This fetches it. */
  const bring = async id => {
    if (!papers().has(id)) {
      for (const g of places()) g.listen(id)
      for (let n = 0; n < 40 && !papers().has(id); n++) await pause(50)
    }
    return must(id)
  }
  /** Keeps a picture and gives the Markdown for it. */
  const keep = (data, w, h, alt = '') => {
    const id = newId() + newId()
    pictures.set(id, Promise.resolve(data))
    own.savePicture(id, data)
    return `![${alt}](pic:${id}.${w}x${h})`
  }
  /** A picture, from wherever it lies. */
  const picture = id => {
    if (!pictures.has(id))
      pictures.set(
        id,
        new Promise(ok => {
          const stops = places().map(g =>
            g.draw(id, d => {
              stops.forEach(f => f())
              ok(d)
            }),
          )
        }),
      )
    return pictures.get(id)
  }
  /** A board, made or called something else. */
  const board = async ({ id = newId(), ...is }) => {
    const old = boards().get(id),
      now = { at: Date.now(), ...old, ...is, id }
    if (old && ['name', 'folder'].every(k => old[k] === now[k]) && ['room', 'key'].every(k => old.share?.[k] === now.share?.[k]))
      return old
    changes({ is: 'board', id, board: now })
    if (rooms.has(id) && old && old.name !== now.name) void rooms.get(id).at.saveBoard(now)
    await own.saveBoard(now)
    return now
  }

  /* ---- a board that several have ---- */
  const shared = id => {
    const share = boards().get(id)?.share
    if (!share) throw new Error('This board is not shared')
    if (!share.own) throw new Error('Only whoever shares it can do that')
    return share
  }
  const lying = id => [...papers().values()].filter(p => p.board === id && alive(state(), p))
  /** Lays a board back into the own graph. */
  const home = (b, l) => {
    changes({ is: 'board', id: b.id, board: b })
    changes({ is: 'listed', id: b.id, ids: new Set(l.map(p => p.id)) })
    return own.fill(b, l)
  }
  /** Moves a board into a room of its own, under a key of its own. */
  const share = async id => {
    const b = boards().get(id)
    if (b?.share) return shared(id)
    if (!b || !whole(state(), id)) throw new Error('Not all of this board is here yet')
    await own.done()
    const { pub, priv, epub, epriv } = await SEA.pair({ pq: false }),
      is = { ...newRoom(), me: chance(12), pair: { pub, priv, epub, epriv }, own: true }
    await ask('PUT', is, '', { pub })
    const was = lying(id)
    changes({ is: 'board', id, board: { ...b, share: is } })
    const r = rooms.get(id)
    await r.at.fill(b, was)
    if (!(await r.line.settled())) {
      home(b, lying(id))
      throw new Error('The relay did not take all of it')
    }
    // Only now the own graph lets go of it.
    await own.saveBoard({ ...b, share: is })
    await own.put('on/' + id, { '-': null, ...Object.fromEntries(was.map(p => [p.id, null])) })
    void present(id)
    return is
  }
  /** Takes it back into the own graph. Nobody else gets in any more, and at the relay nothing is left. */
  const unshare = async id => {
    const is = shared(id),
      { share: _, ...b } = boards().get(id),
      was = lying(id)
    await Promise.all(
      was.flatMap(p => [...p.text.matchAll(/\]\(pic:([a-z0-9]+)\./g)].map(m => Promise.race([picture(m[1]), pause(8000)]))),
    )
    await ask('DELETE', is)
    await home(b, was)
  }
  /** Says in the room what one is called there, and over which link one came. */
  const present = async (id, name = state().me) => {
    const { share } = boards().get(id)
    if (share.me)
      await rooms
        .get(id)
        .at.savePerson({ id: share.me, name: agent ? 'Agent' : name, link: share.own ? undefined : await sum(share.key) })
  }
  /** What one is called on every shared board. Nothing means the random name again. */
  const call = async said => {
    const name = cleanName(said)
    if (name === state().me) return
    changes({ is: 'me', name })
    await Promise.all([own.saveMe(name), ...[...rooms.keys()].map(id => present(id, name))])
  }
  /** Everybody who has come to a board, oneself among them. given: they wrote that name themselves. */
  const people = id => {
    const share = boards().get(id)?.share,
      r = rooms.get(id)
    if (!share?.me) return []
    const known = state().who.get(share.room) ?? new Map(),
      here = new Set(r?.on ? r.here : []),
      mine = { id: share.me, name: state().me }
    return [...new Set([share.me, ...known.keys(), ...here])].map(p => {
      const is = p === share.me ? { ...known.get(p), ...mine } : known.get(p)
      return {
        id: p,
        name: is?.name || randomName(p),
        given: !!is?.name,
        link: is?.link,
        me: p === share.me,
        here: p === share.me || here.has(p),
      }
    })
  }
  /** One more link to a board. Each has a key of its own. */
  const invite = async (id, name = '') => {
    const is = await share(id),
      secret = newSecret(),
      door = await doorOf(secret),
      b = boards().get(id)
    await ask('POST', is, '/links', {
      id: await sum(door),
      box: await SEA.encrypt({ pair: is.pair, name: b.name }, boxOf(secret)),
      mine: await own.seal({ name, secret }),
    })
    return { name, link: linkOf(is.room, secret) }
  }
  const links = async id => {
    const is = shared(id)
    return Promise.all(
      (await ask('GET', is, '/links')).map(async ({ mine, ...l }) => {
        const o = await own.unseal(mine)
        const came = people(id).filter(p => p.link === l.id)
        return {
          ...l,
          name: came.map(p => (p.given ? p.name : o?.name || p.name)).join(', ') || o?.name || '',
          link: o && linkOf(is.room, o.secret),
        }
      }),
    )
  }
  /** Whoever has this link is out, at once. */
  const revoke = (id, link) => ask('DELETE', shared(id), '/links/' + link)
  /** Comes in over a link. Whoever is in already stays in. */
  const enter = async link => {
    const l = joinOf(link)
    if (!l) throw new Error('That is no link to a board')
    const had = [...boards().values()].find(b => b.share?.room === l.room)
    if (had?.share.own) return had
    const key = await doorOf(l.secret),
      { pub, box } = await ask('GET', { room: l.room, key }),
      is = await SEA.decrypt(box, boxOf(l.secret))
    if (is?.pair?.pub !== pub) throw new Error('That is no link to a board')
    const me = agent ? (await sum('agent ' + key)).slice(0, 16) : (had?.share.me ?? chance(12)),
      b = await board({
        id: had?.id ?? l.room,
        name: had?.name ?? is.name ?? 'Shared',
        share: { room: l.room, key, me, pair: is.pair },
      })
    void present(b.id)
    return b
  }
  const leave = id => {
    own.forget(id)
    return own.put('boards', { [id]: null })
  }
  /** Takes a whole board away, or leaves it when it is somebody else's. Whoever was let onto it is out. Gives back a way to bring it back, to oneself only. */
  const drop = async id => {
    const share = boards().get(id)?.share
    if (!boards().has(id)) throw new Error('That board is not there any more')
    if (share?.own) await unshare(id)
    await own.done()
    const was = share && !share.own ? [] : [...(state().listed.get(id)?.ids ?? [])],
      lies = to => (was.length ? own.put('on/' + id, Object.fromEntries(was.map(p => [p, to(p)]))) : undefined)
    await own.put('boards', { [id]: null })
    if (boards().has(id)) own.forget(id)
    await lies(() => null)
    return async () => {
      await lies(p => ({ '#': own.soul('p/' + p) }))
      await own.put('boards', { [id]: { '#': own.soul('b/' + id) } })
    }
  }

  /** Everything of one's own goes to a room as well, sealed, so that all devices with this key have it. It is made the first time. */
  const along = { on: false, is: false }
  const goAlong = async () => {
    if (along.is) return
    along.is = true
    const door = await ownRoom(pair)
    while (
      !(await ask('PUT', door, '', { pub: pair.pub }).then(
        () => true,
        e => {
          if (e.shut) throw e
        },
      ))
    )
      await pause(15_000)
    along.line = line({
      gun,
      atoms,
      pub: pair.pub,
      door: () => door,
      on: on => {
        along.on = on
        changes({ is: 'nothing' })
      },
    })
  }

  own.open()
  return {
    pair,
    gun,
    SEA,
    news,
    lost,
    state,
    get papers() {
      return papers()
    },
    get boards() {
      return boards()
    },
    get lines() {
      return shelf().lines
    },
    soul: own.soul,
    node: own.node,
    seal: own.seal,
    lex,
    follow,
    must,
    inside,
    at,
    joined,
    find,
    outline,
    line: between,
    alive: p => alive(state(), p),
    trail: id => trail(state(), id),
    whole: id => whole(state(), id),
    /** Is everything there that is said to be there? */
    ready: () => {
      const s = state()
      return !!s.all && s.all.every(id => whole(s, id))
    },
    on: board => [...papers().values()].filter(p => p.board === board && !p.a && alive(state(), p)).sort((a, b) => a.at - b.at),
    /** What names it, each with the sentence in which it does. */
    leads: id => (shelf().from.get(id) ?? []).filter(p => p.id !== id).map(p => ({ paper: p, says: sentence(p.text, id) })),
    add,
    change,
    join,
    again,
    bring,
    keep,
    picture,
    board,
    along,
    goAlong,
    share,
    unshare,
    invite,
    links,
    people,
    call,
    me: () => state().me,
    revoke,
    enter,
    leave,
    drop,
    /** Was there a board, and somebody took it away? */
    dropped: id => state().none.has(id),
    /** Whether the line to the room of a board stands, and whether that has been so for a while. */
    room: id => {
      const r = rooms.get(id)
      const long = r && Date.now() - r.since > 4000
      return r && { on: r.on, off: !r.on && long, long, own: !!r.share.own, settled: r.line.settled }
    },
    wake: () => {
      for (const { line } of [along, ...rooms.values()]) line?.wake()
    },
    close: () => {
      for (const { line } of [along, ...rooms.values()]) line?.close()
    },
    left: () => places().flatMap(g => g.left()),
    /** Everything that was written has been put away. */
    done: async () => {
      await Promise.all(places().map(g => g.done()))
    },
  }
}

export { FIELDS, STICKERS, newId, graph }
