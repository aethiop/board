import test from 'node:test'
import is from 'node:assert/strict'
import { G, peer, until, wait } from './bench.mjs'

const texts = l => l.map(p => G.nameOf(p.text))
/** A board with a paper, three notes in it, one of them with two in it again, another paper that names it, and a line. */
async function kitchen(g) {
  const b = await g.board({ name: 'Kitchen' }),
    light = g.add({ text: '## Light\n\nIt comes from the east.', board: b.id }),
    wall = g.add({ text: `## The wall\n\nTake it down, and [Light](#${light.id}) comes in.`, board: b.id })
  const pro = g.add({ text: 'Warm in the morning', in: light.id }),
    con = g.add({ text: 'Dark at night', in: light.id }),
    ask = g.add({ text: 'How wide is the window?', in: light.id }),
    a = g.add({ text: 'Two metres', in: ask.id }),
    z = g.add({ text: 'Three', in: ask.id }),
    line = g.join(wall.id, ask.id, 'makes room')
  await g.done()
  return { b, light, wall, pro, con, ask, a, z, line }
}
test('papers lie in papers, and one can walk between them', async t => {
  const s = await peer(t),
    g = s.graph(),
    { b, light, wall, pro, con, ask, a, z } = await kitchen(g)
  is.deepEqual(texts(g.inside(b.id)), ['Light', 'The wall'])
  is.deepEqual(texts(g.inside(light.id)), ['Warm in the morning', 'Dark at night', 'How wide is the window?'])
  is.deepEqual(texts(g.trail(a.id)), ['Light', 'How wide is the window?', 'Two metres'])
  is.deepEqual(
    g.leads(light.id).map(l => [l.paper.id, l.says]),
    [[wall.id, 'Take it down, and Light comes in.']],
  )
  const go = async (id, way) => texts(await g.follow(id, way))
  is.equal((await go(light.id, 'in')).length, 3)
  is.deepEqual(await go(light.id, 'from'), ['The wall'])
  is.deepEqual((await go(wall.id, 'to')).sort(), ['How wide is the window?', 'Light'])
  is.deepEqual(await go(a.id, 'up > from'), ['The wall'])
  is.deepEqual(await go(a.id, 'up up'), ['Light'])
  await is.rejects(g.follow(light.id, 'sideways'), /no way/)
  is.throws(() => g.change(light.id, { in: a.id }), /in itself/)
  is.equal(pro.board, con.board)
  is.equal(z.in, ask.id)
})
test('a line joins two, wherever they lie, and is gone and back with them', async t => {
  const s = await peer(t),
    g = s.graph(),
    { b, light, wall, ask, line } = await kitchen(g),
    n = g.on(b.id).length
  is.deepEqual(
    g.joined(ask.id).map(j => [j.paper.id, j.says]),
    [[wall.id, 'makes room']],
  )
  is.equal(g.join(ask.id, wall.id).id, line.id, 'two are joined once, whichever way')
  is.throws(() => g.join(wall.id, wall.id), /two ends/)
  is.throws(() => g.join(wall.id, 'nobody'), /no paper/)
  is.equal(g.inside(b.id).length, 2, 'it lies nowhere')
  is.equal(n, 7, 'and is no paper')
  is.equal(g.find('room').length, 0)
  is.match(
    g.outline(b.id),
    new RegExp(`Lines:\\n- \`${line.id}\` The wall \`${wall.id}\` → How wide is the window\\? \`${ask.id}\`: makes room$`),
  )
  g.change(light.id, { gone: true })
  is.equal(g.lines.length, 0, 'an end that lies in something taken away is away')
  g.change(light.id, { gone: null })
  is.equal(g.lines.length, 1)
  // Named in a text as well: taking the line away leaves that way open.
  const l = g.join(wall.id, light.id)
  g.change(l.id, { gone: true })
  g.change(line.id, { gone: true })
  await g.done()
  is.deepEqual(texts(await g.follow(wall.id, 'to')), ['Light'])
  g.change(line.id, { gone: null })
  g.change(wall.id, { text: '## The wall' })
  await g.done()
  is.deepEqual(texts(await g.follow(wall.id, 'to')), ['How wide is the window?'])
  const h = G.graph({ ...s, pair: s.pair })
  await until(() => h.whole(b.id))
  is.deepEqual(
    h.lines.map(l => [l.a, l.b, l.text]),
    [[wall.id, ask.id, 'makes room']],
    'another device has it, too',
  )
})
test('what was taken away comes back with all that lay in it', async t => {
  const s = await peer(t),
    g = s.graph(),
    { b, light, ask } = await kitchen(g),
    n = g.on(b.id).length
  const before = g.change(light.id, { gone: true })
  await g.done()
  is.equal(g.on(b.id).length, 1)
  is.equal(g.alive(g.papers.get(ask.id)), false)
  is.equal(g.leads(light.id).length, 1)
  g.change(light.id, before)
  await g.done()
  is.equal(g.on(b.id).length, n)
  is.equal((await g.follow(light.id, 'in')).length, 3)
})
test('it finds words in any order and without their accents, and tags as tags', async t => {
  const s = await peer(t),
    g = s.graph(),
    b = await g.board({ name: 'One' }),
    c = await g.board({ name: 'Two' })
  g.add({ text: '## Café on the corner\n\n#place with a green door', board: b.id })
  g.add({ text: 'A place to sit', board: c.id })
  is.deepEqual(texts(g.find('door cafe')), ['Café on the corner'])
  is.equal(g.find('place').length, 2)
  is.equal(g.find('#place').length, 1)
  is.equal(g.find('#pla').length, 1)
  is.equal(g.find('place', c.id).length, 1)
  is.equal(g.find('  ').length, 0)
})
test('everything is there again after a new start, and what is stored can be read by nobody', async t => {
  const s = await peer(t),
    g = s.graph(),
    { b, light } = await kitchen(g),
    pic = g.keep('data:image/png;base64,AAAA', 4, 3, 'A plan'),
    id = /pic:(\w+)\./.exec(pic)[1]
  g.change(light.id, { text: `## Light\n\n${pic}\n\nFrom the west.` })
  await g.done()
  const all = g.outline(b.id)
  await s.stop()
  const { DatabaseSync } = await import('node:sqlite'),
    db = new DatabaseSync(s.dir + '/gun.sqlite', { readOnly: true }),
    stored = JSON.stringify(db.prepare('select * from atoms').all())
  db.close()
  for (const secret of ['Light', 'makes room', 'Kitchen', 'west', 'base64,AAAA', s.pair.priv, s.pair.epriv])
    is.ok(!stored.includes(secret), secret)
  const n = await peer(t, { dir: s.dir, keyless: true })
  is.equal(n.graph(), undefined, 'no key, no graph')
  const h = n.enter(s.pair)
  await until(() => h.ready())
  is.equal(h.outline(b.id), all)
  is.equal(await h.picture(id), 'data:image/png;base64,AAAA')
})
test('what was still being put away when the page was shut is there the next time', async t => {
  const s = await peer(t),
    g = s.graph(),
    b = await g.board({ name: 'Kitchen' })
  await g.done()
  is.deepEqual(g.left(), [])
  const p = g.add({ text: 'Half a word', board: b.id }),
    left = JSON.parse(JSON.stringify(g.left()))
  is.deepEqual(
    left.map(l => l.text),
    ['Half a word'],
  )
  await g.done()
  is.deepEqual(g.left(), [])
  const h = G.graph({ ...s, pair: s.pair })
  await until(() => h.whole(b.id))
  h.again({ ...left[0], id: 'other1' })
  await h.done()
  is.equal((await until(() => g.papers.get('other1'))).text, 'Half a word')
  g.change(p.id, { text: 'A whole sentence' })
  g.again(left[0])
  is.equal(g.papers.get(p.id).text, 'A whole sentence', 'what is newer stays')
})
test('two who write in the same paper at once end with the same text', async t => {
  const s = await peer(t),
    g = s.graph(),
    { b, light } = await kitchen(g),
    h = G.graph({ ...s, pair: s.pair })
  await until(() => h.whole(b.id))
  for (let n = 0; n < 12; n++) {
    g.change(light.id, { text: `## Light\n\none ${n}` })
    h.change(light.id, { text: `## Light\n\ntwo ${n}` })
  }
  await g.done()
  await h.done()
  await until(() => g.papers.get(light.id).text === h.papers.get(light.id).text)
  is.match(g.papers.get(light.id).text, / 11$/)
})
test('one can walk it in plain GUN, as the guide says', async t => {
  const s = await peer(t),
    g = s.graph(),
    { light, ask, con } = await kitchen(g),
    seen = [],
    { gun, SEA, pair } = s
  gun
    .get(`~${pair.pub}/from/${light.id}`)
    .map()
    .once(async paper => seen.push((await SEA.decrypt(paper.text, pair)).t))
  await until(() => seen.length)
  await new Promise(ok => setTimeout(ok, 150))
  is.equal(seen.length, 1)
  is.match(seen[0], /^## The wall/)
  is.ok(ask && con)
})
test('a board is taken away with all that is on it, on every device, and comes back whole', async t => {
  const s = await peer(t),
    g = s.graph(),
    b = await g.board({ name: 'Old' }),
    a = g.add({ text: '## Paper', board: b.id }),
    c = g.add({ text: 'Inside', in: a.id })
  await g.done()
  await until(() => g.whole(b.id))
  const back = await g.drop(b.id)
  await g.done()
  is.ok(!g.boards.has(b.id) && g.dropped(b.id) && !g.papers.has(a.id))
  is.equal(g.find('paper').length, 0)
  s.enter(s.pair)
  const h = s.graph()
  await until(() => h.ready())
  await wait(150)
  is.ok(!h.boards.has(b.id) && h.dropped(b.id) && !h.papers.has(a.id), 'after a new start too')
  await back()
  for (const x of [g, h]) await until(() => x.boards.has(b.id) && x.whole(b.id) && x.papers.has(c.id))
  is.equal(h.inside(a.id)[0].text, 'Inside')
  g.change(c.id, { text: 'Inside again' })
  await until(() => h.papers.get(c.id).text === 'Inside again')
  is.equal(g.boards.get(b.id).name, 'Old')
})
