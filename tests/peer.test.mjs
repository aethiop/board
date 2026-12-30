import test from 'node:test'
import is from 'node:assert/strict'
import { request } from 'node:http'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { G, peer, until, wait } from './bench.mjs'

const code = s =>
  Promise.all(
    ['gun.js', 'sea.js'].map(async n => {
      const f = readdirSync(join(s.dir, 'lib')).find(f => f.endsWith(encodeURIComponent('/' + n)))
      return readFileSync(join(s.dir, 'lib', f), 'utf8')
    }),
  ).then(l => l.join('\n;var GUN = window.GUN;\n'))
/** Another device: a GUN of its own with nothing in it, connected to the peer. */
async function device(t, s, pair, opt = {}) {
  const store = new Map(),
    atoms = {
      put(soul, key, val, state) {
        const n = store.get(soul) ?? new Map(),
          was = n.get(key)
        store.set(soul, n)
        if (!was || was.state <= state) n.set(key, { key, val, state })
      },
      read: (soul, at) => {
        const [a, b] = typeof at === 'string' ? [at, at] : G.range(at)
        return [...(store.get(soul) ?? new Map()).values()].filter(r => r.key >= a && r.key <= b)
      },
    }
  const d = G.gunOn(await code(s), { crypto: globalThis.crypto, TextEncoder, TextDecoder }, atoms, {
    WebSocket,
    peers: [`${s.url.replace('http', 'ws')}/gun`],
    ...opt,
  })
  t.after(() => {
    for (const p of Object.values(d.gun._.opt.peers)) {
      p.retry = 0
      p.wire?.close?.()
    }
  })
  d.graph = pair && G.graph({ ...d, pair })
  return d
}
/** As a browser would ask, with any name in its head. */
const ask = (s, path, headers = {}, method = 'GET', body) =>
  new Promise((ok, no) => {
    const q = request({ host: '127.0.0.1', port: s.port, path, method, headers }, async r => {
      let text = ''
      for await (const d of r.setEncoding('utf8')) text += d
      ok({ status: r.statusCode, text, headers: r.headers })
    })
    q.on('error', no)
    q.end(body)
  })

test('a device with the key gets everything, and both hear each other', async t => {
  const s = await peer(t),
    g = s.graph(),
    b = await g.board({ name: 'Garden' }),
    p = g.add({ text: '## Beds\n\nFour of them.', board: b.id }),
    pic = /pic:(\w+)\./.exec(g.keep('data:image/png;base64,QUJD', 1, 1))[1]
  await g.done()
  const d = (await device(t, s, s.pair)).graph
  await until(() => d.ready())
  is.equal(d.papers.get(p.id).text, '## Beds\n\nFour of them.')
  is.equal(await d.picture(pic), 'data:image/png;base64,QUJD')
  d.change(p.id, { text: '## Beds\n\nFive.' })
  await until(() => g.papers.get(p.id).text.endsWith('Five.'))
  const n = g.add({ text: 'Water?', in: p.id })
  await until(() => d.papers.get(n.id))
  is.equal(d.inside(p.id)[0].text, 'Water?')
})
test('nobody without the private key can write into it or read it', async t => {
  const s = await peer(t),
    g = s.graph(),
    b = await g.board({ name: 'Garden' }),
    p = g.add({ text: '## Beds', board: b.id })
  await g.done()
  const soul = g.soul('p/' + p.id),
    before = JSON.stringify(s.atoms.read(soul))
  // One who knows the public key, has another pair, and pretends.
  const other = await s.SEA.pair({ pq: false }),
    d = await device(t, s, { ...other, pub: s.pair.pub }, { secure: false })
  d.gun.get(soul).get('text').put('"mine now"')
  d.gun.get(`~${s.pair.pub}/boards`).put({ mine: 'x' })
  d.gun.get('elsewhere').put({ a: 1 })
  await wait(500)
  is.equal(JSON.stringify(s.atoms.read(soul)), before)
  is.equal(s.atoms.read(`~${s.pair.pub}/boards`).length, 1)
  is.equal(s.atoms.read('elsewhere').length, 0, 'what nobody has signed is not taken at all')
  is.equal(g.papers.get(p.id).text, '## Beds')
  const e = await device(t, s, { ...other, pub: s.pair.pub })
  await wait(300)
  is.equal([...e.graph.papers.values()].length, 0, 'what comes stays sealed')
})
test('whoever has a key of their own has a graph of their own on the same peer', async t => {
  const s = await peer(t),
    g = s.graph()
  g.add({ text: 'Mine', board: (await g.board({ name: 'Mine' })).id })
  const other = await s.SEA.pair({ pq: false }),
    d = (await device(t, s, other)).graph,
    b = await d.board({ name: 'Theirs' }),
    p = d.add({ text: 'Theirs', board: b.id })
  await d.done()
  const e = (await device(t, s, other)).graph
  await until(() => e.papers.get(p.id))
  is.deepEqual(
    [...e.boards.values()].map(b => b.name),
    ['Theirs'],
  )
  is.deepEqual(
    [...g.boards.values()].map(b => b.name),
    ['Mine'],
  )
})
test('many devices that ask for the same at once all get it', async t => {
  const s = await peer(t),
    g = s.graph(),
    b = await g.board({ name: 'Garden' }),
    pics = [...Array(24).keys()].map(
      n => /pic:(\w+)\./.exec(g.keep('data:image/png;base64,' + String(n).padStart(20000, 'A'), 1, 1))[1],
    )
  g.add({ text: 'One', board: b.id })
  await g.done()
  const l = await Promise.all([...Array(5)].map(() => device(t, s, s.pair))),
    got = await Promise.race([Promise.all(l.flatMap(d => pics.map(id => d.graph.picture(id)))), wait(9000)])
  is.equal(got?.length, 120, 'not one is lost')
})
test('nobody comes in by another name or from another page', async t => {
  const s = await peer(t, { names: ['computer.example:4840', '# a remark'] }),
    own = `127.0.0.1:${s.port}`,
    state = async h => (await ask(s, '/', h)).status
  is.equal(await state({ host: own }), 200)
  is.equal(await state({ host: 'computer.example:4840' }), 200)
  is.equal(await state({ host: 'evil.example' }), 403)
  is.equal(await state({ host: own, origin: 'https://evil.example' }), 403)
  is.equal(await state({ host: own, 'sec-fetch-site': 'cross-site' }), 403)
  const json = { 'content-type': 'application/json' },
    hello = '{"jsonrpc":"2.0","id":1,"method":"ping"}'
  is.equal((await ask(s, '/mcp', { host: own, ...json }, 'POST', hello)).status, 200)
  is.equal(
    (await ask(s, '/mcp', { host: 'computer.example:4840', ...json }, 'POST', hello)).status,
    403,
    'agents and keys only on the computer itself',
  )
  is.equal((await ask(s, '/key', { host: 'computer.example:4840', ...json }, 'POST', '{"off":true}')).status, 403)
  is.equal((await ask(s, '/mcp', { host: own, 'content-type': 'text/plain' }, 'POST', hello)).status, 415)
  is.equal(
    (
      await ask(s, '/gun', {
        host: 'evil.example',
        connection: 'Upgrade',
        upgrade: 'websocket',
        'sec-websocket-key': 'x',
        'sec-websocket-version': '13',
      })
    ).status,
    403,
  )
})
test('the page may fetch nothing from outside, and says nothing about the key', async t => {
  const s = await peer(t),
    r = await fetch(s.url),
    page = await r.text(),
    rules = r.headers.get('content-security-policy'),
    about = await (await fetch(s.url + '/about')).text()
  is.match(rules, /default-src 'none'/)
  is.deepEqual(
    [...rules.matchAll(/(?:https?|wss?):\/\/[^ ;]+/g)].map(m => m[0]).filter(u => !u.includes(String(s.port))),
    [G.at, G.at.replace('http', 'ws')],
    'only the relay',
  )
  is.match(page, /<html data-peer/)
  is.ok(!/esm\.sh|jsdelivr/.test(page))
  for (const k of ['priv', 'epriv', 'epub']) is.ok(!about.includes(s.pair[k]) && !page.includes(s.pair[k]))
  is.equal((await fetch(s.url + '/key.json')).status, 404)
  is.equal((await fetch(s.url + '/../data/key.json')).status, 404)
  is.equal((await fetch(s.url + '/%2e%2e/key.json')).status, 404)
  const have = await (await fetch(`${s.url}/have/${s.pair.pub}`)).json()
  is.ok(Object.values(have).every(v => typeof v === 'number'))
})
test('agents are let in with a key, and out again', async t => {
  const s = await peer(t, { keyless: true }),
    pair = await s.SEA.pair({ pq: false }),
    file = join(s.dir, 'key.json')
  await is.rejects(s.tool('board', { list: true }), /No key yet/)
  is.equal(
    (await s.post('/key', { ...pair, priv: (await s.SEA.pair({ pq: false })).priv })).status,
    400,
    'two halves that do not belong together',
  )
  is.equal((await s.post('/key', { pub: 'x' })).status, 400)
  is.ok(!existsSync(file))
  is.equal((await s.post('/key', pair)).status, 200)
  is.equal(statSync(file).mode & 0o777, 0o600)
  is.equal(await s.tool('board', { list: true }), 'No board yet')
  is.equal((await s.post('/key', { off: true })).status, 200)
  is.ok(!existsSync(file))
  await is.rejects(s.tool('board', { list: true }), /No key yet/)
  is.ok(
    readdirSync(s.dir).some(f => /^key-.+\.json$/.test(f)),
    'the old one is kept',
  )
})
