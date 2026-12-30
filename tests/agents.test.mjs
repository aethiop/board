import test from 'node:test'
import is from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { FILE, G, folder, gone, idOf, peer, until } from './bench.mjs'

/** The smallest PNG there is. */
const DOT = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

test('an agent reads, writes and walks', async t => {
  const s = await peer(t),
    dir = join(s.dir, 'house')
  mkdirSync(dir)
  const png = join(s.dir, 'plan.png')
  writeFileSync(png, DOT)
  is.equal(await s.tool('board', {}, dir), '# house\n\nNothing here yet.', 'a folder has a board as soon as somebody asks')
  const out = await s.tool(
    'write',
    {
      papers: [
        { key: 'light', text: `## Light\n\n![The plan](${png})\n\nIt comes from the east.` },
        { text: '## The wall\n\nTake it down, and [Light](#light) comes in.' },
        { in: 'light', key: 'dark', text: 'Dark at night' },
        { key: 'q', in: 'light', text: 'How wide is the window?' },
        { in: 'q', text: 'Two metres' },
      ],
      lines: [{ from: 'light', to: 'dark', says: 'until six' }],
    },
    dir,
  )
  const [light, wall, dark, q, two] = ['Light', 'The wall', 'Dark at night', 'How wide', 'Two metres'].map(n => idOf(out, n)),
    g = s.graph()
  is.ok(light && wall && dark && q && two)
  is.match(g.papers.get(light).text, /!\[The plan\]\(pic:\w+\.1x1\)/)
  is.equal(
    g.papers.get(wall).text,
    `## The wall\n\nTake it down, and [Light](#${light}) comes in.`,
    'a key in a text leads to the paper',
  )
  const all = await s.tool('board', {}, dir)
  is.ok(all.startsWith('# house'))
  is.match(all, new RegExp(`Lines:\\n- \`\\w+\` Light \`${light}\` → Dark at night \`${dark}\`: until six$`))
  is.match(await s.tool('write', { board: 'house', lines: [{ from: wall, to: two }] }), /^- `\w+` The wall → Two metres$/)
  is.match(await s.tool('board', { paper: light }), /Named in:\n- `\w+` The wall: Take it down, and Light comes in\./)
  is.match(await s.tool('follow', { id: wall, way: 'to > in' }), /Dark at night/)
  is.match(await s.tool('find', { words: 'metres' }), /Two metres \(house\)/)
  is.equal(await s.tool('find', { words: 'nowhere' }), 'Nothing')
  is.equal(g.papers.get(q).in, light)
  is.equal(await s.tool('remove', { ids: [light] }), 'Taken away')
  is.doesNotMatch(await s.tool('board', {}, dir), /Dark at night/)
  is.equal(await s.tool('remove', { ids: [light], off: true }), 'Back')
  is.match(await s.tool('board', {}, dir), /Dark at night/)
  is.equal(await s.tool('board', { list: true }), `- house (5) ${dir}`)
})
test('a sticker is read, put on and taken off by an agent', async t => {
  const s = await peer(t),
    g = s.graph(),
    out = await s.tool('write', { papers: [{ text: 'Lemons', sticker: 'heart' }, { text: 'Bread' }] }),
    [lemons, bread] = ['Lemons', 'Bread'].map(n => idOf(out, n))
  is.match(await s.tool('board', {}), new RegExp(`\`${lemons}\` \\[heart\\] Lemons`))
  await s.tool('write', {
    papers: [
      { id: lemons, sticker: '' },
      { id: bread, sticker: 'star' },
    ],
  })
  is.equal(g.papers.get(lemons).m, undefined)
  is.equal(g.papers.get(bread).m, 'star')
  is.equal(g.papers.get(bread).text, 'Bread', 'its words stay')
  await is.rejects(s.tool('write', { papers: [{ text: 'Cups', sticker: 'crown' }] }), /one of heart/)
  is.equal(await s.tool('find', { words: 'Cups' }), 'Nothing')
})
test('an agent starts a board when it is asked to, and finds it from any folder', async t => {
  const s = await peer(t),
    dir = join(s.dir, 'house'),
    other = join(s.dir, 'shop')
  mkdirSync(dir)
  mkdirSync(other)
  await s.tool('write', { board: 'Kitchen', new: true, papers: [{ text: '## Light' }] }, dir)
  await s.tool('write', { board: 'kitchen', new: true, papers: [{ text: '## Table' }] }, other)
  is.equal(await s.tool('board', { list: true }), '- Kitchen (2)')
  is.match(await s.tool('board', { board: 'Kitchen' }, other), /## Light[\s\S]*## Table/)
})
test('what was taken away can be brought back after a new start as well', async t => {
  const s = await peer(t),
    out = await s.tool('write', { papers: [{ text: '## Light' }] }),
    id = idOf(out, 'Light')
  await s.tool('remove', { ids: [id] })
  await s.stop()
  const n = await peer(t, { dir: s.dir, keyless: true })
  n.enter(s.pair)
  is.equal(await n.tool('remove', { ids: [id], off: true }), 'Back')
  is.match(await n.tool('board'), /## Light/)
})
test('what is wrong is said in words one can do something with', async t => {
  const s = await peer(t)
  await s.tool('write', { papers: [{ text: 'One' }] })
  const two = await s.tool('write', {
      papers: [
        { key: 'a', text: 'Two' },
        { key: 'b', text: 'Three' },
      ],
      lines: [{ from: 'a', to: 'b' }],
    }),
    line = /`(\w+)` Two →/.exec(two)[1]
  await is.rejects(
    s.tool('write', { papers: [{ key: 'n', text: 'Never written' }], lines: [{ from: line, to: 'n' }] }),
    /is a line, not a paper/,
  )
  is.equal(await s.tool('find', { words: 'Never' }), 'Nothing', 'half of it is not written')
  for (const [name, args, says] of [
    ['write', { papers: [] }, /nothing in them/],
    ['write', {}, /nothing in them/],
    ['write', { lines: [{ from: 'one', to: 'two' }] }, /no paper "one"/],
    ['write', { papers: [{ text: ' ' }] }, /some Markdown/],
    ['write', { papers: [{ text: 'x', in: 'nobody' }] }, /no paper "nobody"/],
    ['board', { board: 'Nowhere' }, /no board "Nowhere"/],
    ['follow', { id: 'nobody', way: 'in' }, /no paper/],
    ['write', { papers: [{ text: `![x](${FILE})` }] }, /no picture/],
  ])
    await is.rejects(s.tool(name, args), says, name)
  is.deepEqual((await (await s.post('/mcp', { jsonrpc: '2.0', id: 1, method: 'nothing' })).json()).error.code, -32601)
  is.equal((await s.post('/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202)
  is.equal(
    (await fetch(s.url + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' })).status,
    400,
  )
})
test('a program that speaks over stdio finds the graph, and wakes it when it sleeps', { timeout: 40000 }, async t => {
  const dir = folder(),
    work = join(dir, 'some project')
  mkdirSync(work)
  const port = await new Promise(ok => {
    const n = createServer().listen(0, '127.0.0.1', () => {
      const { port } = n.address()
      n.close(() => ok(port))
    })
  })
  // A key has to be there first: the page makes it when somebody lets agents in.
  const first = await G.serve({ port: 0, dir })
  writeFileSync(join(dir, 'key.json'), JSON.stringify(await first.SEA.pair({ pq: false })))
  await first.close()
  const p = spawn(process.execPath, [FILE, 'mcp'], {
      cwd: work,
      env: { ...process.env, PORT: String(port), DATA: dir },
      stdio: ['pipe', 'pipe', 'inherit'],
    }),
    got = new Map()
  let rest = ''
  t.after(() => {
    p.kill()
    for (const id of execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean))
      process.kill(Number(id))
    setTimeout(() => gone(dir), 300)
  })
  p.stdout.setEncoding('utf8').on('data', d => {
    rest += d
    const l = rest.split('\n')
    rest = l.pop()
    for (const s of l) {
      const m = JSON.parse(s)
      got.set(m.id, m)
    }
  })
  const say = async (id, method, params) => {
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    return until(() => got.get(id), 15000)
  }
  is.equal((await say(1, 'initialize', { protocolVersion: '2025-11-25' })).result.protocolVersion, '2025-11-25')
  p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
  is.deepEqual(
    (await say(2, 'tools/list')).result.tools.map(t => t.name),
    ['board', 'write', 'find', 'follow', 'remove', 'share'],
  )
  await say(3, 'tools/call', { name: 'write', arguments: { papers: [{ text: '## ሀሳብ\n\nA thought with “signs” of its own' }] } })
  is.match(
    (await say(4, 'tools/call', { name: 'board', arguments: {} })).result.content[0].text,
    /^# some project\n\n- `\w+` ## ሀሳብ/,
  )
})
test('every project of T3 Code gets a board, called as it is there', async t => {
  const dir = folder(),
    file = join(dir, 't3.sqlite'),
    db = new DatabaseSync(file)
  db.exec(
    'create table projection_projects (project_id text, title text, workspace_root text, updated_at text, deleted_at text, archived_at text)',
  )
  const add = db.prepare('insert into projection_projects values (?,?,?,?,?,?)')
  add.run('p1', 'House', '/work/house', '3', null, null)
  add.run('p2', 'Old', '/work/old', '2', null, '1')
  add.run('p3', 'Gone', '/work/gone', '1', '1', null)
  db.close()
  is.deepEqual(
    G.projects([file]).map(p => p.name),
    ['House'],
  )
  is.deepEqual(G.projects([join(dir, 'nothing')]), [])
  is.deepEqual(G.projects(['']), [])
  process.env.T3_FILE = file
  t.after(() => {
    process.env.T3_FILE = ''
  })
  const s = await peer(t, { dir })
  is.equal(await s.tool('board', { list: true }), '- House (0) /work/house')
  is.equal(await s.tool('board', {}, '/work/house/deep/inside'), '# House\n\nNothing here yet.', 'a folder in it belongs to it')
})
test('a project’s board keeps the name somebody gave it, and stays away when somebody took it away', async t => {
  const dir = folder(),
    file = join(dir, 't3.sqlite'),
    db = new DatabaseSync(file)
  db.exec('create table projection_projects (project_id text, title text, workspace_root text, updated_at text, deleted_at text)')
  const add = db.prepare('insert into projection_projects values (?,?,?,?,null)')
  add.run('p1', 'House', '/work/house', '3')
  add.run('p2', 'Shed', '/work/shed', '2')
  process.env.T3_FILE = file
  t.after(() => {
    process.env.T3_FILE = ''
    db.close()
  })
  const s = await peer(t, { dir }),
    g = s.graph()
  is.match(await s.tool('board', { list: true }), /House[^]*Shed/)
  await until(() => g.whole('p1') && g.whole('p2'))
  await g.board({ id: 'p1', name: 'Our place', named: true })
  await g.drop('p2')
  await g.done()
  db.exec("update projection_projects set title = 'Home'")
  writeFileSync(join(dir, 'key.json'), JSON.stringify(s.pair), { mode: 0o600 })
  await s.stop()
  const e = await peer(t, { dir })
  is.equal(await e.tool('board', { list: true }), '- Our place (0) /work/house')
  is.equal(await e.tool('board', { list: true }), '- Our place (0) /work/house')
})
