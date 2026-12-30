import test from 'node:test'
import is from 'node:assert/strict'
import { G } from './bench.mjs'

const paper = text => ({ text }),
  over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const SIZE = { folder: [204, 272], paper: [204, 272], note: [150, 150], picture: [236, 150] },
  many = l =>
    Object.entries(l).flatMap(([kind, n]) =>
      [...Array(n).keys()].map(i => ({ id: kind + i, w: SIZE[kind][0], h: SIZE[kind][1] })),
    ),
  big = { id: 'big', big: true, w: 342, h: 456 }
const near = (p, b, by = 1) =>
  p.x >= b.x - by &&
  p.x <= b.x + b.w + by &&
  p.y >= b.y - by &&
  p.y <= b.y + b.h + by &&
  (Math.abs(p.x - b.x) <= by || Math.abs(p.x - b.x - b.w) <= by || Math.abs(p.y - b.y) <= by || Math.abs(p.y - b.y - b.h) <= by)

test('what something looks like comes from what is in it', () => {
  is.equal(G.kindOf(paper('A few words')), 'note')
  is.equal(G.kindOf(paper('Why?')), 'note')
  is.equal(G.kindOf(paper('## A name')), 'paper')
  is.equal(G.kindOf(paper('word '.repeat(90))), 'paper')
  is.equal(G.kindOf(paper('')), 'paper')
  is.equal(G.kindOf(paper('![](pic:a.4x3)')), 'picture')
  is.equal(G.kindOf(paper('![](pic:a.4x3)\n\nThe harbour')), 'picture')
  is.equal(G.kindOf(paper('Why?'), [paper('Because')]), 'folder', 'whatever has something in it is a folder')
})
test('a paper is called something else, and the rest of it stays', () => {
  is.equal(G.called('## Light\n\nFrom the east', 'Sun'), '## Sun\n\nFrom the east')
  is.equal(G.called('# Light', 'Sun'), '# Sun')
  is.equal(G.called('Why?', 'Sun'), '## Sun')
  is.equal(G.called('##', 'Sun'), '## Sun')
  is.equal(G.called('![](pic:a.4x3)', 'Sun'), '![](pic:a.4x3)\n\n## Sun')
})
for (const [name, wide] of [
  ['a wide screen', 1.55],
  ['a phone', 0.42],
])
  for (const all of [
    { folder: 1 },
    { note: 2 },
    { paper: 3 },
    { folder: 11, picture: 3 },
    { note: 14, paper: 1 },
    { paper: 9, folder: 4, picture: 5, note: 26 },
    {},
  ])
    for (const l of [[big, ...many(all)], many(all)])
      test(`${name}: nothing lies on something else, ${JSON.stringify(all)}${l[0]?.big ? ' around a paper' : ''}`, () => {
        const at = G.lay(l, [], wide),
          b = l.map(t => at[t.id])
        is.ok(b.every(Boolean), 'each has a place')
        for (let i = 0; i < b.length; i++) for (let j = 0; j < i; j++) is.ok(!over(b[i], b[j]), `${l[i].id} and ${l[j].id}`)
        if (l[0]?.big) is.deepEqual([at.big.x, at.big.y], [-171, -228], 'it lies in the middle')
      })
test('what was put somewhere stays there, and what is new comes beside what it is joined with', () => {
  const l = many({ note: 3 })
  Object.assign(l[0], { x: 0, y: 0 })
  Object.assign(l[1], { x: 3000, y: 10 })
  const at = G.lay(l, [{ a: 'note1', b: 'note2' }])
  is.deepEqual([at.note0.x, at.note1.x, at.note1.y], [0, 3000, 10])
  is.ok(Math.abs(at.note2.x - 3000) < 400, JSON.stringify(at.note2))
})
test('what is joined lies near by, with room for the line and for what stands on it', () => {
  const l = many({ paper: 1, note: 6 }),
    lines = [
      ['paper0', 'note5', 'falls on'],
      ['note5', 'note4', ''],
      ['note4', 'note3', 'because of that'],
      ['note0', 'paper0', ''],
    ].map(([a, b, says]) => ({ a, b, says, text: says }))
  for (const wide of [1.55, 0.42]) {
    const at = G.lay(l, lines, wide)
    for (const { a, b, says } of lines) {
      const p = at[a],
        q = at[b],
        x = Math.max(p.x - q.x - q.w, q.x - p.x - p.w),
        y = Math.max(p.y - q.y - q.h, q.y - p.y - p.h)
      is.ok(x >= (says ? 70 + says.length * 8 : 78) || y >= 78, `${a} ${b}: ${x} ${y}`)
      is.ok(x < 420 && y < 420, `far away ${a} ${b}: ${x} ${y}`)
    }
  }
})
test('no line runs behind something else, as long as there is another way', () => {
  const l = many({ paper: 2, note: 7 }),
    lines = [
      ['paper0', 'note0'],
      ['note1', 'note2'],
      ['note1', 'note3'],
      ['note2', 'note4'],
      ['paper1', 'note4'],
      ['note0', 'paper1'],
      ['note1', 'paper0'],
      ['note4', 'note5'],
    ].map(([a, b]) => ({ a, b, text: '' }))
  for (const wide of [1.55, 0.42]) {
    const at = G.lay(l, lines, wide)
    for (const { a, b } of lines) {
      const s = G.thread(at[a], at[b]),
        on = t => ({
          x: (1 - t) ** 2 * s.from.x + 2 * (1 - t) * t * s.bend.x + t * t * s.to.x,
          y: (1 - t) ** 2 * s.from.y + 2 * (1 - t) * t * s.bend.y + t * t * s.to.y,
        })
      for (const o of l)
        if (o.id !== a && o.id !== b)
          for (let i = 0; i <= 40; i++) {
            const p = on(i / 40),
              q = at[o.id]
            is.ok(!(p.x > q.x && p.x < q.x + q.w && p.y > q.y && p.y < q.y + q.h), `${a} ${b} behind ${o.id}, ${wide}`)
          }
    }
  }
})
test('a line runs from rim to rim', () => {
  const a = { x: 0, y: 0, w: 100, h: 80 }
  for (const b of [
    { x: 400, y: 10, w: 150, h: 150 },
    { x: -20, y: 500, w: 60, h: 60 },
    { x: -600, y: -700, w: 200, h: 300 },
    { x: 130, y: 0, w: 90, h: 80 },
  ]) {
    const s = G.thread(a, b, undefined, 0)
    is.ok(near(s.from, a, 4) && near(s.to, b, 4), JSON.stringify([s, b]))
  }
  is.equal(G.thread(a, { x: 20, y: 10, w: 300, h: 300 }), undefined, 'none where the one lies on the other')
})
test('some things in even rows: none on another, one colour after the other, and off what lies there', () => {
  const l = [3, 1, 3, undefined, 1, 2, undefined].map((c, i) => ({
      id: 'n' + i,
      c,
      x: i * 31,
      y: (i * 17) % 60,
      w: 150,
      h: 150,
    })),
    put = others => {
      const at = G.even(l, others)
      return l.map(o => ({ ...o, ...at[o.id] }))
    }
  const b = put([]),
    rows = [...b].sort((p, q) => p.y - q.y || p.x - q.x)
  for (let i = 0; i < b.length; i++) for (let j = 0; j < i; j++) is.ok(!over(b[i], b[j]))
  is.deepEqual(
    rows.map(o => o.c ?? 0),
    [0, 0, 1, 1, 2, 3, 3],
  )
  is.ok(new Set(b.map(o => o.x)).size <= 4 && new Set(b.map(o => o.y)).size <= 3)
  const m = { x: 100, y: 20, w: 204, h: 272 }
  for (const o of put([m])) is.ok(!over(o, m), 'not on what lies there')
  is.deepEqual(Object.keys(G.even(l.slice(0, 1))), ['n0'])
})

test('words without a paper stay words, however many they are', () => {
  const long = 'word '.repeat(90)
  is.equal(G.kindOf({ text: long }), 'paper')
  is.equal(G.kindOf({ text: long, c: 9 }), 'note')
  is.equal(G.kindOf({ text: '![](pic:abc.3x2)', c: 9 }), 'picture')
})
