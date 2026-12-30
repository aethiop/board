import { bare } from './words.js'

const GAP = 46,
  /** The colour that is none: words that stand on the board itself, without a paper. */
  LOOSE = 9
/** What something looks like on a board: whatever has something in it is a folder. Words without a paper stay words, however many they are. */
function kindOf(p, kids = []) {
  const words = bare(p.text),
    head = /^\s*#/.test(words),
    pictured = /!\[[^\]]*\]\(/.test(p.text)
  if (kids.length) return 'folder'
  if (!words) return pictured ? 'picture' : 'paper'
  if (p.c === LOOSE && !pictured) return 'note'
  return head || words.length > 240 ? 'paper' : pictured ? 'picture' : 'note'
}
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })
/** Places all around, the nearest first, on a board that is so much wider than high. */
const around = new Map()
/** The free place that is nearest to a point, or to the first thing that lies there. apart: how far from each of them it has to stay, spoils: how many lines it would get in the way of. */
function free(all, w, h, near = all[0] && mid(all[0]), wide = 1.55, apart = () => [], spoils = () => 0) {
  if (!near) return { x: -w / 2, y: -h / 2 }
  let l = around.get(wide)
  if (!l) {
    l = []
    for (let i = -90; i <= 90; i++) for (let j = -90; j <= 90; j++) l.push([i * 28, j * 28, Math.hypot(i, j * wide)])
    around.set(
      wide,
      l.sort((a, b) => a[2] - b[2]),
    )
  }
  let best,
    least = Infinity,
    tries = all.length > 40 ? 300 : 1500
  for (const [dx, dy, far] of l) {
    if (!tries || far * 0.4 >= least) break
    const b = { x: Math.round(near.x + dx - w / 2), y: Math.round(near.y + dy - h / 2), w, h }
    if (!all.every(o => clear([o], b, ...apart(o)))) continue
    tries--
    const cost = spoils(b) * 40 + far * 0.4
    if (cost < least) {
      least = cost
      best = { x: b.x, y: b.y }
    }
  }
  return best ?? { x: Math.round(Math.max(...all.map(b => b.x + b.w)) + GAP), y: Math.round(near.y - h / 2) }
}
const clear = (l, b, gap = GAP, high = gap) =>
  l.every(o => o.x + o.w + gap <= b.x || b.x + b.w + gap <= o.x || o.y + o.h + high <= b.y || b.y + b.h + high <= o.y)
/** All around what lies in the middle, evenly, and as near as it can be with room for a line to be seen. What is too much for one ring lies in the next. */
function ring(all, things, wide) {
  const c = mid(all[0]),
    N = 360
  let far = 1
  for (let n = 0, size = 14; n < things.length; n += size, size += 10)
    for (const l = things.slice(n, n + size); ; far += 0.03) {
      const rx = 200 * far * wide,
        ry = 200 * far,
        spot = i => {
          const a = (i / N + (l.length < 4 ? 0 : 0.75)) * 2 * Math.PI
          return { x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry }
        },
        on = (t, i) => {
          const p = spot(i)
          return { x: Math.round(p.x - t.w / 2), y: Math.round(p.y - t.h / 2), w: t.w, h: t.h }
        }
      // Once around, each as near to the one before as it may be. What is left of the way then goes between them, the same everywhere.
      const steps = []
      let i = 0,
        last = on(l[0], 0)
      for (const t of l.slice(1)) {
        let k = i
        while (k < N && !clear([last], on(t, k))) k++
        steps.push(k - i)
        i = k
        last = on(t, k)
      }
      let need = 0
      if (l.length > 1) while (need < N && !clear([on(l.at(-1), N - need)], on(l[0], N))) need++
      const left = (N - i - need) / l.length
      if (left < 0) continue
      let k = 0
      const at = l.map((t, m) => on(t, (k += m ? steps[m - 1] + left : 0)))
      if (at.every((b, m) => clear(all, b, n ? GAP : 78) && clear(at.slice(0, m), b, GAP * 0.8))) {
        all.push(...at)
        break
      }
    }
}
/** Where everything lies: where it was put, and what nobody has put anywhere in a ring around what is in the middle, or beside what it is joined with.
 *  things: { id, w, h, x, y, big }, lines: { a, b }, wide: how much wider than high it should be */
function lay(things, lines = [], wide = 1.55) {
  const at = {},
    all = [],
    put = (t, p) => {
      all.push((at[t.id] = { x: p.x, y: p.y, w: t.w, h: t.h }))
    },
    rest = []
  for (const t of things)
    if (t.x != null) put(t, t)
    else rest.push(t)
  if (rest[0]?.big && !all.length) (put(rest[0], { x: -rest[0].w / 2, y: -rest[0].h / 2 }), rest.shift())
  if (things[0]?.big && all.length === 1) {
    // What is small is spread among what is large.
    const large = rest.filter(t => t.h > 200),
      small = rest.filter(t => t.h <= 200),
      l = []
    large.forEach((t, i) => {
      l.push(t)
      while (small.length && l.length - i - 1 < ((i + 1) * (rest.length - large.length)) / large.length) l.push(small.shift())
    })
    l.push(...small)
    ring(all, l, wide)
    l.forEach((t, i) => {
      at[t.id] = all[i + 1]
    })
    return at
  }
  // First what has the most to do with others, then whatever is joined with what lies there already. A line needs room to be seen, and its words need room as well.
  const of = new Map(things.map(t => [t.id, []])),
    wires = [],
    way = (a, b) => {
      const p = mid(a),
        q = mid(b),
        c = slack(a, b)
      return Array.from({ length: 25 }, (_, i) => {
        const t = i / 24,
          u = 1 - t
        return { x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, y: u * u * p.y + 2 * u * t * c.y + t * t * q.y }
      })
    }
  const under = (o, l) => l.some(p => p.x > o.x - 12 && p.x < o.x + o.w + 12 && p.y > o.y - 12 && p.y < o.y + o.h + 12),
    hang = id => {
      for (const [to] of of.get(id)) if (at[to]) wires.push([at[id], at[to], way(at[id], at[to])])
    }
  for (const l of lines) {
    of.get(l.a)?.push([l.b, l.text])
    of.get(l.b)?.push([l.a, l.text])
  }
  for (const l of lines) if (at[l.a] && at[l.b]) wires.push([at[l.a], at[l.b], way(at[l.a], at[l.b])])
  while (rest.length) {
    let next = 0,
      most = -1
    rest.forEach((t, i) => {
      const l = of.get(t.id),
        n = l.filter(([id]) => at[id]).length * 100 + l.length
      if (n > most) {
        most = n
        next = i
      }
    })
    const [t] = rest.splice(next, 1),
      to = new Map(
        of
          .get(t.id)
          .filter(([id]) => at[id])
          .map(([id, says]) => [at[id], says]),
      ),
      by = [...to.keys()].map(mid),
      m = a => by.reduce((s, p) => s + p[a], 0) / by.length
    put(
      t,
      free(
        all,
        t.w,
        t.h,
        by.length ? { x: m('x'), y: m('y') } : undefined,
        wide,
        o => (!to.has(o) ? [] : to.get(o) ? [Math.min(230, 70 + to.get(o).length * 8.4), 96] : [78]),
        b => {
          let n = 0
          for (const [, , l] of wires) if (under(b, l)) n++
          for (const o of to.keys()) {
            const l = way(b, o)
            for (const x of all) if (x !== o && under(x, l)) n++
          }
          return n
        },
      ),
    )
    hang(t.id)
  }
  return at
}
/** The same again, as long as nothing has changed. */
let asked, given
function laid(...is) {
  const k = JSON.stringify(is)
  if (k !== asked) {
    given = lay(...is)
    asked = k
  }
  return given
}
/** All of it, as one box. */
const hull = l => {
  if (!l.length) return
  const x = Math.min(...l.map(b => b.x)),
    y = Math.min(...l.map(b => b.y))
  return { x, y, w: Math.max(...l.map(b => b.x + b.w)) - x, h: Math.max(...l.map(b => b.y + b.h)) - y }
}
/** A line hangs a little, like a thread. The point that pulls it down. */
/** Some things in even rows, where they lie already: one colour after the other, and else as one reads. others: what must not be covered. */
function even(l, others = [], gap = 18) {
  const b = hull(l),
    line = o => Math.round(o.y / 90),
    all = [...l].sort((p, q) => (p.c ?? 0) - (q.c ?? 0) || line(p) - line(q) || p.x - q.x),
    wide = l.length < 4 ? Infinity : Math.sqrt(l.reduce((n, o) => n + (o.w + gap) * (o.h + gap), 0) * 1.3),
    at = {}
  let x = 0,
    y = 0,
    high = 0
  for (const o of all) {
    if (x && x + o.w / 2 > wide) {
      x = 0
      y += high + gap
      high = 0
    }
    at[o.id] = { x, y, w: o.w, h: o.h }
    x += o.w + gap
    high = Math.max(high, o.h)
  }
  const is = hull(Object.values(at)),
    m = mid(b),
    here = { x: m.x - is.w / 2, y: m.y - is.h / 2 },
    to = clear(others, { ...here, w: is.w, h: is.h }, 12) ? here : free(others, is.w, is.h, m)
  return Object.fromEntries(Object.entries(at).map(([id, o]) => [id, { x: Math.round(to.x + o.x), y: Math.round(to.y + o.y) }]))
}
const slack = (a, b) => {
  const p = mid(a),
    q = mid(b),
    d = Math.hypot(p.x - q.x, p.y - q.y)
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 + Math.min(110, d * 0.17) }
}
/** The part of a line that can be seen between two boxes: where it leaves the one, the point that bends it, where it comes to the other, and its middle. */
function thread(a, b, c = slack(a, b), off = 9) {
  const p = mid(a),
    q = mid(b),
    at = t => {
      const u = 1 - t
      return { x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, y: u * u * p.y + 2 * u * t * c.y + t * t * q.y }
    }
  const within = (o, r) => r.x >= o.x - off && r.x <= o.x + o.w + off && r.y >= o.y - off && r.y <= o.y + o.h + off,
    N = 48
  /** Between a point that lies in a box and one that does not: the rim. */
  const rim = (o, i, out) => {
    for (let n = 0; n < 9; n++) {
      const m = (i + out) / 2
      if (within(o, at(m))) i = m
      else out = m
    }
    return out
  }
  let i = N,
    j = 0
  while (i >= 0 && !within(a, at(i / N))) i--
  while (j <= N && !within(b, at(j / N))) j++
  const s = i < 0 ? 0 : i === N ? 1 : rim(a, i / N, (i + 1) / N),
    e = j > N ? 1 : !j ? 0 : rim(b, j / N, (j - 1) / N)
  if (e - s < 0.004) return
  const mix = (s, t) => ({
    x: (1 - s) * (1 - t) * p.x + ((1 - s) * t + s * (1 - t)) * c.x + s * t * q.x,
    y: (1 - s) * (1 - t) * p.y + ((1 - s) * t + s * (1 - t)) * c.y + s * t * q.y,
  })
  return { from: at(s), bend: mix(s, e), to: at(e), middle: at((s + e) / 2) }
}
/** Always the same small turn for the same thing. */
const turnOf = (id, most = 1.7) => {
  let n = 7
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) % 997
  return +((n / 498 - 1) * most).toFixed(2)
}

export { LOOSE, GAP, kindOf, mid, around, free, clear, ring, lay, asked, given, laid, hull, even, slack, thread, turnOf }
