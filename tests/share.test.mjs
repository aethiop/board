// These need a relay: npm run relay in one window, and RELAY=http://127.0.0.1:4850 npm test in another.
import test from 'node:test'
import is from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { FILE, G, folder, gone, peer, until, wait } from './bench.mjs'

const skip = !process.env.RELAY && 'no RELAY',
  late = 9000
const program = dir =>
  ['gun.js', 'sea.js']
    .map(n =>
      readFileSync(
        join(
          dir,
          'lib',
          readdirSync(join(dir, 'lib')).find(f => f.endsWith(encodeURIComponent('/' + n))),
        ),
        'utf8',
      ),
    )
    .join(G.BETWEEN)
/** Somebody with a key and a store of their own, and no peer: as a browser that opens the site. */
async function person(t, { atoms = G.atomsIn(':memory:'), pair } = {}) {
  const dir = folder()
  t.after(() => gone(dir))
  const made = G.gunOn(program(dir), { crypto: globalThis.crypto, TextEncoder, TextDecoder }, atoms, {
    WebSocket: false,
    line: true,
  })
  const g = G.graph({ ...made, pair: pair ?? (await made.SEA.pair({ pq: false })) })
  g.atoms = atoms
  t.after(() => g.close())
  return g
}
const names = (g, b) =>
  g
    .on(b)
    .map(p => G.nameOf(p.text))
    .sort()
/** A board with a few things on it, and a link to it. */
async function shared(t, name = 'Trip') {
  const g = await person(t),
    mine = await g.board({ name: 'Only mine' }),
    secret = g.add({ text: '## Diary', board: mine.id }),
    b = await g.board({ name, folder: '/home/somebody/trip' })
  const pic = g.keep('data:image/png;base64,QUJD', 4, 3, 'A map'),
    a = g.add({ text: `## Train\n\n${pic}`, board: b.id }),
    c = g.add({ text: 'By night', in: a.id }),
    d = g.add({ text: 'Boat', board: b.id }),
    l = g.join(a.id, d.id, 'or')
  const old = g.add({ text: 'Thrown away', board: b.id })
  g.change(old.id, { gone: true })
  await g.done()
  await until(() => g.whole(b.id))
  const { link } = await g.invite(b.id, 'Friend')
  return { g, b, a, c, d, l, mine, secret, link, pic }
}

test('whoever has a link gets the board and nothing else, and both see at once what the other does', { skip }, async t => {
  const { g, b, a, d, l, link } = await shared(t),
    f = await person(t),
    n = await f.enter(link)
  await until(() => f.whole(n.id), late)
  is.match(link, /^https:\/\/ariob\.org\/#join=[\w-]{16}\.[\w-]{24}$/)
  is.equal(n.name, 'Trip')
  is.deepEqual(
    [...f.boards.values()].map(b => b.name),
    ['Trip'],
  )
  is.equal(f.boards.get(n.id).folder, undefined, 'where it lies on a computer is nobody’s business')
  is.deepEqual(names(f, n.id), names(g, b.id))
  is.equal(f.papers.size, 4, 'what was thrown away before did not come along')
  is.equal(f.papers.get(l.id).text, 'or')
  is.equal(f.inside(a.id)[0].text, 'By night')
  is.equal(await f.picture(/pic:(\w+)\./.exec(a.text)[1]), 'data:image/png;base64,QUJD')
  const p = f.add({ text: 'Tickets?', board: n.id })
  await until(() => g.papers.get(p.id), late)
  is.equal(g.papers.get(p.id).board, b.id)
  g.change(d.id, { text: 'Ship', x: 12 })
  await until(() => f.papers.get(d.id).text === 'Ship', late)
  is.equal(f.papers.get(d.id).x, 12)
  f.change(a.id, { gone: true })
  await until(() => !g.alive(g.papers.get(a.id)), late)
  g.change(a.id, { gone: null })
  await until(() => f.alive(f.papers.get(a.id)), late)
  is.equal(f.inside(a.id).length, 1)
  void f.board({ id: n.id, name: 'Journey' })
  await until(() => g.boards.get(b.id).name === 'Journey', late)
  is.equal(g.boards.get(b.id).folder, '/home/somebody/trip')
  is.deepEqual(
    (await f.follow(a.id, 'to')).map(p => p.id),
    [d.id],
  )
  is.equal((await f.enter(link)).id, n.id, 'twice is once')
})
test('a new start: the owner and the guest find it again, on another device too', { skip }, async t => {
  const { g, b, link } = await shared(t),
    f = await person(t),
    n = await f.enter(link)
  await until(() => f.whole(n.id), late)
  await f.done()
  await g.done()
  const l = names(g, b.id)
  g.close()
  f.close()
  const h = await person(t, { atoms: g.atoms, pair: g.pair })
  await until(() => h.ready(), late)
  is.deepEqual(names(h, b.id), l)
  is.equal(h.boards.get(b.id).name, 'Trip')
  const e = await person(t, { atoms: f.atoms, pair: f.pair })
  await until(() => e.ready(), late)
  is.deepEqual(names(e, n.id), l)
  e.add({ text: 'Again', board: n.id })
  await until(() => names(h, b.id).includes('Again'), late)
})
test('one link is taken back, and the other one stays', { skip }, async t => {
  const { g, b, link } = await shared(t),
    other = await g.invite(b.id, 'Agent'),
    f = await person(t),
    e = await person(t),
    n = await f.enter(link),
    m = await e.enter(other.link)
  await until(() => f.whole(n.id) && e.whole(m.id), late)
  await until(async () => (await g.links(b.id)).every(l => l.here === 1 && l.seen), late)
  const l = await g.links(b.id)
  is.deepEqual(
    l.map(l => l.name),
    ['Friend', 'Agent'],
  )
  is.equal(l[0].link, link)
  let lost
  f.lost.on(b => {
    lost = b.name
  })
  await g.revoke(b.id, l[0].id)
  await until(() => lost, late)
  is.equal(lost, 'Trip')
  is.equal(f.boards.size, 0)
  is.equal(f.papers.size, 0)
  await is.rejects(f.enter(link), /does not open anything any more/)
  const p = g.add({ text: 'Later', board: b.id })
  await until(() => e.papers.get(p.id), late)
  await wait(200)
  is.ok(!f.papers.get(p.id))
  await is.rejects(e.invite(m.id, 'x'), /Only whoever shares it/)
})
test('what is written without a connection goes over as soon as there is one', { skip }, async t => {
  const { g, b, a, link } = await shared(t),
    f = await person(t),
    n = await f.enter(link)
  await until(() => f.whole(n.id), late)
  f.close()
  await wait(100)
  const p = f.add({ text: 'On the plane', board: n.id })
  f.change(a.id, { text: '## Night train' })
  const q = g.add({ text: 'Meanwhile', board: b.id })
  await f.done()
  await wait(400)
  is.ok(!g.papers.get(p.id))
  const e = await person(t, { atoms: f.atoms, pair: f.pair })
  await until(() => g.papers.get(p.id) && e.papers.get(q.id), late)
  await until(() => g.papers.get(a.id).text === '## Night train', late)
})
test('taken back altogether it is only one’s own again, and nothing is left at the relay', { skip }, async t => {
  const { g, b, a, link } = await shared(t),
    f = await person(t),
    n = await f.enter(link)
  await until(() => f.whole(n.id), late)
  const p = f.add({ text: 'From the friend', board: n.id })
  await until(() => g.papers.get(p.id), late)
  await g.unshare(b.id)
  await until(() => !f.boards.size, late)
  await is.rejects(g.links(b.id), /not shared/)
  await is.rejects((await person(t)).enter(link), /does not open/)
  await until(() => g.whole(b.id), late)
  const l = names(g, b.id)
  is.ok(l.includes('From the friend'))
  await g.done()
  g.close()
  const h = await person(t, { atoms: g.atoms, pair: g.pair })
  await until(() => h.ready(), late)
  is.deepEqual(names(h, b.id), l)
  is.equal(await h.picture(/pic:(\w+)\./.exec(a.text)[1]), 'data:image/png;base64,QUJD')
})
test('the relay reads nothing and lets nobody in without a key', { skip }, async t => {
  const { g, b, link } = await shared(t),
    { room, secret } = G.joinOf(link),
    key = await G.doorOf(secret),
    ask = (path = '', k = key, how = 'GET', body) =>
      fetch(`${process.env.RELAY}/r/${room}${path}`, { method: how, headers: { authorization: 'Bearer ' + k }, body })
  is.equal((await ask('', 'a'.repeat(43))).status, 403)
  is.equal((await fetch(`${process.env.RELAY}/r/${room}/have`)).status, 403)
  is.equal((await ask('/links')).status, 403)
  is.equal((await ask('', key, 'DELETE')).status, 403)
  is.equal((await ask('', key, 'PUT', JSON.stringify({ pub: g.pair.pub }))).status, 403)
  const said = JSON.stringify([
    await (await ask()).json(),
    await (await ask('/have')).json(),
    await (await ask('/links', g.boards.get(b.id).share.key)).json(),
  ])
  for (const s of ['Trip', 'Train', 'Friend', secret, g.pair.pub, g.pair.priv, g.boards.get(b.id).share.pair.priv, 'trip'])
    is.ok(!said.includes(s), s)
})
test('somebody who means ill reaches nothing but the shared board', { skip }, async t => {
  const { g, b, a, mine, secret, link } = await shared(t),
    f = await person(t),
    n = await f.enter(link)
  await until(() => f.whole(n.id), late)
  const { pair } = f.boards.get(n.id).share,
    S = f.SEA
  const at = await S.pair({ pq: false }),
    raw = async (soul, o, by = pair) => {
      const w = new WebSocket(`${process.env.RELAY.replace('http', 'ws')}/r/${G.joinOf(link).room}/live`, [
        'graph',
        await G.doorOf(G.joinOf(link).secret),
      ])
      await new Promise(ok => {
        w.onopen = ok
      })
      const now = Date.now(),
        put = { [soul]: { _: { '#': soul, '>': {} } } }
      for (const [k, v] of Object.entries(o)) {
        put[soul]._['>'][k] = now
        put[soul][k] = by ? JSON.stringify({ ':': v, '~': (await S.sign([soul, k, v, now], by, null, { raw: 1 })).s }) : v
      }
      w.send(JSON.stringify({ '#': 'x' + now, put }))
      await wait(300)
      w.close()
    }
  // Not signed, signed by somebody else, and for a place that is not this board.
  const before = await S.encrypt({ t: 'Changed' }, pair)
  await raw(`~${pair.pub}/p/${a.id}`, { text: before }, null)
  await raw(`~${pair.pub}/p/${a.id}`, { text: before }, at)
  await raw(`~${g.pair.pub}/p/${secret.id}`, { text: before }, null)
  is.match(g.papers.get(a.id).text, /Train/)
  // Somebody who may write there says that their paper lies elsewhere, or is one of the private ones.
  const lie = f.add({ text: 'Look here', board: n.id, in: undefined })
  await until(() => g.papers.get(lie.id), late)
  f.papers.get(lie.id).in = secret.id
  f.change(lie.id, { x: 5 })
  await until(() => g.papers.get(lie.id).x === 5, late)
  is.equal(g.inside(secret.id).length, 0)
  is.ok(!g.alive(g.papers.get(lie.id)))
  f.add({ id: secret.id, text: '## Not a diary', board: n.id })
  await wait(500)
  is.equal(g.papers.get(secret.id).text, '## Diary')
  is.equal(g.papers.get(secret.id).board, mine.id)
  is.throws(() => g.change(secret.id, { in: a.id }), /same board/)
  is.throws(() => g.join(secret.id, a.id), /same board/)
})
test('with the key alone every device has everything, without a computer of one’s own', { skip }, async t => {
  const g = await person(t),
    b = await g.board({ name: 'Garden' }),
    p = g.add({ text: '## Beds', board: b.id })
  await g.done()
  void g.goAlong()
  const h = await person(t, { pair: g.pair })
  void h.goAlong()
  await until(() => h.papers.get(p.id), late)
  h.change(p.id, { text: '## Four beds' })
  await until(() => g.papers.get(p.id).text === '## Four beds', late)
  const { link } = await g.invite(b.id, 'Me')
  is.ok(link)
  await until(() => h.boards.get(b.id).share && h.whole(b.id), late)
  is.equal(h.papers.get(p.id).text, '## Four beds')
})
test('an agent that has nothing but the link reads and writes', { skip }, async t => {
  const { g, b, a, link } = await shared(t),
    dir = folder()
  t.after(() => gone(dir))
  const run = (...l) =>
    new Promise((ok, no) =>
      execFile(process.execPath, [FILE, ...l], { env: { ...process.env, DATA: dir } }, (e, out, err) =>
        e ? no(new Error(err)) : ok(out),
      ),
    )
  const said = await run(link)
  is.match(said, /^# Trip\n\nSeveral write on this board/)
  is.match(said, new RegExp(`\`${a.id}\` \\[owner\\] ## Train`))
  await run(
    link,
    'write',
    JSON.stringify({ papers: [{ key: 'n', text: '## Sleeper\n\nFrom ten.' }], lines: [{ from: 'n', to: a.id, says: 'one' }] }),
  )
  await until(() => names(g, b.id).includes('Sleeper'), late)
  is.equal(g.joined(a.id).find(j => j.says === 'one').paper.by, 'agent')
  is.match(await run(link, 'help'), /write\n/)
  await is.rejects(run(link, 'nothing'), /There is no "nothing"/)
  await is.rejects(run(link.slice(0, -4) + 'aaaa'), /does not open anything/)
})
test('over MCP the link is a board like any other, and an agent shares one', { skip }, async t => {
  const { g, b, a, link } = await shared(t),
    s = await peer(t, { keyless: true })
  is.match(await s.tool('board', { board: link }), /Train/)
  await s.tool('write', { board: link, papers: [{ id: a.id, text: '## Slow train' }] })
  await until(() => g.papers.get(a.id).text === '## Slow train', late)
  is.match(await s.tool('board', { list: true }), /Trip \(3\) shared/)
  await s.tool('write', { board: 'Plan', new: true, papers: [{ text: 'First' }] })
  is.equal(await s.tool('share', { board: 'Plan' }), 'Not shared. for makes a link')
  const own = await s.tool('share', { board: 'Plan', for: 'Ada' }),
    n = await g.enter(own)
  await until(() => g.whole(n.id), late)
  is.deepEqual(names(g, n.id), ['First'])
  is.match(await s.tool('share', { board: 'Plan' }), /^- Ada: here now$/)
  is.equal(await s.tool('share', { board: 'Plan', back: 'ada' }), 'Taken back')
  await until(() => !g.boards.has(n.id), late)
  is.ok(b)
})
test('everybody has a random name until they write their own, and one sees who is there', { skip }, async t => {
  const { g, b, link } = await shared(t),
    f = await person(t),
    n = await f.enter(link),
    other = (x, id) => x.people(id).find(p => !p.me),
    self = (x, id) => x.people(id).find(p => p.me)
  await until(() => other(g, b.id)?.here && other(f, n.id)?.here && other(g, b.id).link, late)
  is.match(other(g, b.id).name, /^[A-Z][a-z]+ [A-Z][a-z]+$/)
  is.equal(other(g, b.id).name, self(f, n.id).name)
  is.equal(other(g, b.id).given, false)
  is.equal((await g.links(b.id))[0].name, 'Friend', 'what the link was called, as long as they say nothing')
  await f.call('  Ada  L. ')
  await until(() => other(g, b.id).name === 'Ada L.', late)
  is.equal((await g.links(b.id))[0].name, 'Ada L.')
  await g.call('Bo')
  await until(() => other(f, n.id).name === 'Bo', late)
  is.equal(f.me(), 'Ada L.')
  const e = await person(t, { atoms: f.atoms, pair: f.pair })
  await until(() => e.me() === 'Ada L.', late)
  e.close()
  f.close()
  await until(() => !other(g, b.id).here, late)
  await g.call('')
  is.match(self(g, b.id).name, / /)
})
test('a shared board that is taken away is gone for everybody, and comes back only to oneself', { skip }, async t => {
  const { g, b, a, link } = await shared(t),
    f = await person(t),
    n = await f.enter(link)
  await until(() => f.whole(n.id), late)
  const l = names(g, b.id),
    back = await g.drop(b.id)
  await until(() => !f.boards.size, late)
  is.deepEqual(
    [...g.boards.values()].map(x => x.name),
    ['Only mine'],
  )
  await is.rejects((await person(t)).enter(link), /does not open/)
  await back()
  await until(() => g.whole(b.id), late)
  is.deepEqual(names(g, b.id), l)
  is.equal(g.boards.get(b.id).share, undefined)
  is.equal(g.inside(a.id)[0].text, 'By night')
})
test('whoever leaves a board can come back, and the others keep it', { skip }, async t => {
  const { g, b, link } = await shared(t),
    f = await person(t),
    n = await f.enter(link)
  await until(() => f.whole(n.id), late)
  const back = await f.drop(n.id)
  is.equal(f.boards.size, 0)
  const p = g.add({ text: 'Meanwhile', board: b.id })
  await back()
  await until(() => f.papers.get(p.id), late)
  is.deepEqual(names(f, n.id), names(g, b.id))
})

test('a board on which nothing lies yet can be shared, and an agent begins on it', { skip }, async t => {
  const g = await person(t),
    b = await g.board({ name: 'Empty' })
  await g.done()
  await until(() => g.whole(b.id))
  const { link } = await g.invite(b.id)
  await until(() => g.whole(b.id), 1500)
  const f = await person(t),
    n = await f.enter(link)
  await until(() => f.whole(n.id), 3000)
  const s = await peer(t)
  is.match(await s.tool('board', { board: link }), /Nothing here yet/)
  await s.tool('write', { board: link, papers: [{ text: 'Begun by an agent' }] })
  await until(() => names(g, b.id).join() === 'Begun by an agent' && names(f, n.id).join() === 'Begun by an agent', late)
})

test('a room in which nobody ever said that it is empty opens as well', { skip }, async t => {
  const g = await person(t),
    b = await g.board({ name: 'Old' })
  await g.done()
  const { link } = await g.invite(b.id),
    { share } = g.boards.get(b.id)
  await until(() => g.whole(b.id), 1500)
  // As it was made by an earlier version: a room with a name and nothing else.
  const bare = { room: G.newRoom().room, key: share.key }
  await G.ask('PUT', bare, '', { pub: share.pair.pub })
  const f = await person(t)
  await f.board({ id: 'old', name: 'Old', share: { ...bare, me: share.me, pair: share.pair } })
  await until(() => f.whole('old'), 3000)
  is.ok(link)
})
