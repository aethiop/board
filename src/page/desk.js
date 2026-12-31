import { html, useEffect, useLayoutEffect, useRef, useState } from './lib.js'
import { Inner, LOOSE, NOTE, asThing, homeOf, labelOf, leadOf, linesOn, sizeOf, sizeOfWords, thingsOn, toneOf } from './things.js'
import { GAP, even, free, hull, kindOf, laid, mid, slack, thread, turnOf } from '../layout.js'
import { picturesOf, viewPicture } from './reader.js'
import { G, calm, change, choosePicture, cls, givenIn, shrunk, step, touch, ui, undo, wrong } from './state.js'
import { EASE, SPRING, move, settled, swallow, way } from './ways.js'
import { Over, Write, atHand } from './write.js'
import { Icon, SHAPES, Sticker, TONES, choose, tones } from './signs.js'
import { called, nameOf } from '../words.js'
import { STICKERS } from '../graph.js'

function Desk({ at, under, lifted }) {
  const desk = useRef(null),
    stage = useRef(null),
    grid = useRef(null),
    [size, setSize] = useState(() => [innerWidth, innerHeight]),
    [bar, setBar] = useState(),
    [edit, setEdit] = useState(''),
    [draft, setDraft] = useState(),
    [fan, setFan] = useState(),
    [aim, setAim] = useState(),
    [picks, setPicks] = useState([]),
    [joins, setJoins] = useState(''),
    [away, setAway] = useState(false),
    [grown, setGrown] = useState(),
    // What is being written, as far as it has another size than before.
    [run, setRun] = useState(''),
    [, again] = useState(0)
  const seen = useRef(),
    from = useRef(new Map()),
    hand = useRef(),
    hold = useRef(0),
    soon = useRef(0),
    typed = useRef(''),
    fingers = useRef(new Map()),
    cam = useRef(),
    glides = useRef(0),
    roams = useRef(0),
    touched = useRef(false),
    knob = useRef(null),
    at1 = useRef(),
    web = useRef({ bends: new Map(), till: 0, on: 0, last: 0, off: new Map() }),
    tap = useRef(),
    born = useRef(0),
    mouse = useRef()
  // On a phone the board goes on under the bar of the browser. What lies there cannot be reached.
  const { board } = at,
    [W, all] = size,
    H = Math.min(all, innerHeight),
    narrow = W < 700,
    top = narrow ? 62 : 76
  const things = thingsOn(board, at.desk),
    lead = leadOf(board, at.desk),
    lines = linesOn(things)
  const wide = W < H ? 0.42 : 1.55,
    L = laid(
      things.map(t => {
        const p = grown?.id === t.id ? { ...t.p, s: grown.s } : t.p
        return {
          id: t.id,
          big: t.big,
          ...sizeOf({ ...t, p }),
          ...(t.fixed ? { x: p.ox ?? -171, y: p.oy ?? -228 } : { x: p.x, y: p.y }),
        }
      }),
      lines,
      wide,
    )
  const now = useRef()
  now.current = { things, lines, L, wide, at, under, edit, draft, fan, bar, lead, picks, joins, W, H, narrow }
  /** Words without a paper are as large while one writes them as they will be. */
  const HINT = touch ? 'Write or paste' : 'Write'
  const runs = (text, s = 1) => {
    const { w, size } = sizeOfWords(text?.trim() || HINT)
    return { w: w * s + 8, size: size * s, large: size > 30 }
  }
  const longer = text => setRun(was => (sizeOfWords(was || HINT).w === sizeOfWords(text.trim() || HINT).w ? was : text))
  /** How they stand there: never wider than the screen. */
  const running = (text, s) => {
    const is = runs(text, s)
    return { width: `${is.w}px`, '--size': `${is.size}px`, '--wide': (W - 24) / is.w }
  }
  // A few words are large. When they become many they shrink, and one sees how.
  const inked = draft
      ? draft.c === LOOSE && runs(run).size
      : edit && G.papers.get(edit)?.c === LOOSE && runs(run || G.papers.get(edit).text).size,
    ink = useRef()
  useLayoutEffect(() => {
    const was = ink.current
    ink.current = inked
    if (was && inked && was !== inked && !calm())
      stage.current
        .querySelector('.writes .write')
        ?.animate([{ transform: `scale(${was / inked})` }, { transform: 'none' }], { duration: 220, easing: EASE })
  }, [inked])
  /** A point on the screen, on the board. */
  const spot = (x, y) => {
    const r = desk.current.getBoundingClientRect(),
      c = cam.current
    return { x: (x - r.left - c.x) / c.k, y: (y - r.top - c.y) / c.k }
  }
  const el = id => stage.current.querySelector(`:scope > .thing[data-id="${CSS.escape(id)}"]`),
    thing = id => now.current.things.find(t => t.id === id),
    aside = under || edit || draft || bar

  /* ---- from where one looks ---- */
  const show = () => {
    const c = cam.current,
      s = stage.current.style,
      g = grid.current.style,
      n = 32 * c.k * (c.k < 0.45 ? 2 : 1)
    s.transform = `translate(${c.x}px, ${c.y}px) scale(${c.k})`
    if (web.current.k !== c.k) {
      s.setProperty('--k', (web.current.k = c.k))
      weave()
    }
    g.backgroundSize = `${n}px ${n}px`
    g.backgroundPosition = `${c.x}px ${c.y}px`
  }
  /** Where one would see all of it, or as much as can still be read. */
  const whole = most => {
    const { L, W, H, narrow, lead } = now.current,
      b = hull(Object.values(L))
    if (!b) return { x: W / 2, y: H * 0.46, k: 1 }
    const pad = narrow ? 16 : 56,
      room = [W - 2 * pad, H - top - (narrow ? 60 : 44)],
      fit = Math.min(1, room[0] / b.w, room[1] / b.h),
      least = most ? 0.08 : narrow ? 0.33 : 0.42,
      k = Math.max(least, fit),
      m = mid(fit < least && lead ? L[lead.id] : b)
    return { k, x: W / 2 - m.x * k, y: top + room[1] / 2 - m.y * k }
  }
  const isAway = () => {
    const { L, W, H } = now.current,
      b = hull(Object.values(L)),
      c = cam.current
    return (
      !!b &&
      (b.x * c.k + c.x < -8 ||
        b.y * c.k + c.y < 0 ||
        (b.x + b.w) * c.k + c.x > W + 8 ||
        (b.y + b.h) * c.k + c.y > H + 8 ||
        c.k < 0.2)
    )
  }
  /** The board shows its dots only while it moves. */
  const roam = () => {
    desk.current.classList.add('moves')
    clearTimeout(roams.current)
    roams.current = setTimeout(() => {
      desk.current?.classList.remove('moves')
      setAway(isAway())
    }, 240)
    if (now.current.bar) setBar()
    knobOff()
  }
  const look = (c, mine = true) => {
    cam.current = c
    if (mine) touched.current = true
    show()
    roam()
  }
  const zoomTo = (k, x, y) => {
    const c = cam.current,
      n = Math.min(4, Math.max(0.08, k)),
      f = n / c.k
    look({ k: n, x: x - (x - c.x) * f, y: y - (y - c.y) * f })
  }
  const glide = (to, ms = 520, mine) => {
    cancelAnimationFrame(glides.current)
    const a = cam.current,
      { W, H } = now.current,
      eye = c => ({ x: (W / 2 - c.x) / c.k, y: (H / 2 - c.y) / c.k }),
      p = eye(a),
      q = eye(to)
    if (calm()) {
      look(to, mine)
      return
    }
    let t0
    const go = t => {
      t0 ??= t
      const u = Math.min(1, (t - t0) / ms),
        e = 1 - (1 - u) ** 3.4,
        k = a.k * (to.k / a.k) ** e,
        s = to.k === a.k ? e : (1 / a.k - 1 / k) / (1 / a.k - 1 / to.k)
      look(u === 1 ? to : { k, x: W / 2 - (p.x + (q.x - p.x) * s) * k, y: H / 2 - (p.y + (q.y - p.y) * s) * k }, mine)
      if (u < 1) glides.current = requestAnimationFrame(go)
    }
    glides.current = requestAnimationFrame(go)
  }
  /** Brings something into the middle, if it cannot be seen well where it is. */
  const face = (id, sure) => {
    const b = now.current.L[id],
      c = cam.current,
      { W, H } = now.current
    if (!b) return
    const k = Math.max(c.k, sure ? 0.8 : 0),
      x = b.x * c.k + c.x,
      y = b.y * c.k + c.y
    if (!sure && x > 20 && y > top && x + b.w * c.k < W - 20 && y + b.h * c.k < H - 20) return
    const m = mid(b)
    glide({ k, x: W / 2 - m.x * k, y: H / 2 - m.y * k })
  }
  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      setSize(s => (s[0] === width && Math.abs(s[1] - height) < 1 ? s : [width, height]))
    })
    o.observe(desk.current)
    return () => {
      o.disconnect()
      cancelAnimationFrame(glides.current)
      cancelAnimationFrame(web.current.on)
      clearTimeout(roams.current)
    }
  }, [])
  // Before everything else: what comes in from another board has to know where it goes. Nobody has looked around yet: then all of it stays in view.
  useLayoutEffect(() => {
    if (!cam.current) {
      cam.current = way.land ?? whole()
      touched.current = !!way.land
      way.land = undefined
    } else if (!touched.current) cam.current = whole()
    show()
    setAway(isAway())
  }, [W, H])
  const many = useRef(things.length)
  useLayoutEffect(() => {
    if (many.current === things.length) return
    const was = many.current
    many.current = things.length
    if (!was && !touched.current && !draft) {
      cam.current = whole()
      show()
    } else if (things.length > was && !away && !aside && !hand.current && isAway()) {
      touched.current = false
      glide(whole(), 620, false)
      return
    }
    setAway(isAway())
  })

  /* ---- the lines: each hangs on two things and follows them, wherever they are just now ---- */
  const boxes = measure => {
    const { L, draft, things } = now.current,
      w = web.current,
      wide = new Set(things.filter(t => t.kind === 'folder' && !t.big).map(t => t.id)),
      r = measure && desk.current.getBoundingClientRect(),
      c = cam.current
    // What looks out of a folder at its side belongs to it.
    const out = (id, b) => (wide.has(id) ? { ...b, w: b.w * 1.065 } : b)
    return id => {
      if (id === 'draft') return draft && { x: draft.x, y: draft.y, w: NOTE, h: NOTE }
      const b = L[id]
      if (!b) return
      if (measure) {
        const e = el(id)?.getBoundingClientRect()
        if (e?.width)
          return out(id, {
            x: (e.left - r.left - c.x) / c.k,
            y: (e.top - r.top - c.y) / c.k,
            w: e.width / c.k,
            h: e.height / c.k,
          })
      }
      const o = w.off.get(id)
      return out(id, o ? { ...b, x: b.x + o.x, y: b.y + o.y } : b)
    }
  }
  const draw = (dt, measure) => {
    const w = web.current,
      box = boxes(measure),
      g = hand.current,
      still = calm() || !dt,
      els = new Map([...stage.current.querySelectorAll('.lines:not(.ends) > g')].map(e => [e.dataset.l, e])),
      tops = new Map([...stage.current.querySelectorAll('.ends > g')].map(e => [e.dataset.l ?? 'p' + e.dataset.p, e])),
      ends = (w.ends = []),
      all = [...now.current.lines]
    let lively = false
    if (now.current.draft?.by) all.push({ id: 'draft', a: now.current.draft.by, b: 'draft' })
    if (g?.pull) all.push({ id: 'pull', a: g.pull.id, to: g.pull.over ?? g.pull.at, b: g.pull.over })
    for (const l of all) {
      const e = els.get(l.id),
        a = box(l.a),
        b = l.b ? box(l.b) : l.to && { ...l.to, w: 0, h: 0 }
      if (!e || !a || !b) {
        e?.toggleAttribute('hidden', true)
        continue
      }
      const to = slack(a, b)
      let c = w.bends.get(l.id)
      if (!c || still) w.bends.set(l.id, (c = { ...to, vx: 0, vy: 0 }))
      else {
        for (let n = 0; n < 2; n++) {
          const s = dt / 2
          c.vx += ((to.x - c.x) * 210 - c.vx * 15) * s
          c.vy += ((to.y - c.y) * 210 - c.vy * 15) * s
          c.x += c.vx * s
          c.y += c.vy * s
        }
        if (Math.abs(c.vx) + Math.abs(c.vy) + Math.abs(to.x - c.x) + Math.abs(to.y - c.y) > 0.7) lively = true
        else Object.assign(c, to, { vx: 0, vy: 0 })
      }
      const s = thread(a, b, c, 0),
        top = tops.get(l.id)
      e.toggleAttribute('hidden', !s)
      top?.toggleAttribute('hidden', !s)
      if (!s) continue
      const d = `M${s.from.x.toFixed(1)} ${s.from.y.toFixed(1)}Q${s.bend.x.toFixed(1)} ${s.bend.y.toFixed(1)} ${s.to.x.toFixed(1)} ${s.to.y.toFixed(1)}`
      for (const p of e.children) p.setAttribute('d', d)
      if (top)
        [s.from, s.to].forEach((p, n) => {
          const o = top.children[n]
          o.setAttribute('cx', p.x.toFixed(1))
          o.setAttribute('cy', p.y.toFixed(1))
        })
      ends.push({ id: l.a, ...s.from })
      if (l.b) ends.push({ id: l.b, ...s.to })
      const word = stage.current.querySelector(`:scope > .word[data-id="${CSS.escape(l.id)}"]`)
      if (word) word.style.transform = `translate(${s.middle.x.toFixed(1)}px, ${s.middle.y.toFixed(1)}px) translate(-50%, -50%)`
    }
    // What nothing leads to yet has a dot as well, to pull a line out of.
    for (const [k, e] of tops)
      if (e.dataset.p) {
        const b = box(k.slice(1))
        if (!b) continue
        const p = { x: b.x + b.w, y: b.y + b.h / 2 }
        e.firstChild.setAttribute('cx', p.x.toFixed(1))
        e.firstChild.setAttribute('cy', p.y.toFixed(1))
        ends.push({ id: e.dataset.p, ...p })
      }
    return lively
  }
  /** Goes on as long as something moves. ms: how long the things themselves will. */
  const weave = (ms = 0) => {
    const w = web.current
    w.till = Math.max(w.till, performance.now() + ms)
    if (!w.on) w.on = requestAnimationFrame(spin)
  }
  const spin = t => {
    const w = web.current,
      dt = Math.min(0.034, w.last ? (t - w.last) / 1000 : 0.016)
    w.on = 0
    w.last = t
    if (!stage.current) return
    if (draw(dt, t < w.till) || t < w.till || hand.current?.moving) w.on = requestAnimationFrame(spin)
    else w.last = 0
  }
  /** A new line grows from the one to the other. */
  const grows = id =>
    requestAnimationFrame(() => {
      const g = stage.current?.querySelector(`.lines > g[data-l="${CSS.escape(id)}"]`)
      if (!g || calm()) return
      g.querySelector('.ink').animate(
        [
          { strokeDasharray: '1 2', strokeDashoffset: 1 },
          { strokeDasharray: '1 2', strokeDashoffset: 0 },
        ],
        { duration: 420, easing: EASE, fill: 'backwards' },
      )
    })

  /* ---- coming here from another board: everything moves from where it was seen last ---- */
  useLayoutEffect(() => {
    const f = way.flight,
      first = !way.begun
    way.flight = undefined
    way.begun = true
    if (first && !f && !calm()) stage.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: EASE })
    if (!f || (!things.length && !f.at.size)) return
    const { ghost, at: was } = f,
      into = lead && was.get(lead.id),
      k = cam.current.k
    ghost.classList.add('ghost')
    desk.current.before(ghost)
    for (const e of ghost.querySelectorAll('.lines, .word'))
      e.animate([{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], { duration: 140, fill: 'forwards' })
    for (const e of stage.current.querySelectorAll('.lines, .word'))
      e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 120, fill: 'backwards' })
    const gone = [...ghost.querySelectorAll('.thing')]
    // Into a folder: what is in it comes out of it. Out again: it goes back into the one it came from.
    let n = 0
    for (const t of things) {
      const e = el(t.id),
        r = was.get(t.id) ?? (into && was.get(at.desk))
      if (e && r && (was.has(t.id) || into))
        move(e, r, k, { delay: was.has(t.id) ? 0 : Math.min(260, 26 * n++), ms: 520, fade: !was.has(t.id) })
      else if (e)
        e.animate(
          [
            { opacity: 0, transform: 'scale(.97)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 340, delay: 60, easing: EASE, fill: 'backwards' },
        )
    }
    weave(860)
    for (const e of gone) {
      const id = e.dataset.id,
        p = G.papers.get(id.split(':')[0]),
        home = things.find(t => t.kind === 'folder' && p && G.trail(p.id).some(x => x.id === t.id)),
        r = e.getBoundingClientRect()
      if (things.some(t => t.id === id)) {
        e.style.visibility = 'hidden'
        continue
      }
      const h = home && el(home.id)?.getBoundingClientRect()
      if (h) swallow(e, r, h, 330)
      else e.animate([{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], { duration: 220, fill: 'forwards' })
    }
    void settled(ghost).then(() => ghost.remove())
  }, [])
  /* whatever gets another place goes there */
  useLayoutEffect(() => {
    const old = seen.current
    seen.current = new Map(things.map(t => [t.id, L[t.id]]))
    if (!old || calm() || hand.current?.moving) {
      from.current.clear()
      return
    }
    let any = false
    for (const t of things) {
      const e = el(t.id),
        a = old.get(t.id),
        b = L[t.id],
        r = from.current.get(t.id)
      if (!e || !b) continue
      if (r) move(e, r, cam.current.k, { ms: 420 })
      else if (!a) {
        if (document.querySelector('.ghost')) continue
        e.animate(
          [
            { opacity: 0, transform: 'scale(.9)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 380, easing: SPRING },
        )
      } else if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 1 && !grown)
        e.animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)` }, { transform: 'none' }], {
          duration: 460,
          easing: EASE,
        })
      else continue
      any = true
    }
    from.current.clear()
    if (any) weave(480)
  })
  /* a line somebody else has drawn grows as soon as its papers are there */
  const strung = useRef()
  useLayoutEffect(() => {
    const had = strung.current
    strung.current = new Set(lines.map(l => l.id))
    if (!had || calm()) return
    for (const l of lines)
      if (l.own && !had.has(l.id) && G.papers.get(l.id)?.by === 'agent') {
        const id = CSS.escape(l.id),
          late = { duration: 420, delay: 240, easing: EASE, fill: 'backwards' }
        stage.current.querySelector(`.lines:not(.ends) > g[data-l="${id}"] .ink`)?.animate(
          [
            { strokeDasharray: '1 2', strokeDashoffset: 1 },
            { strokeDasharray: '1 2', strokeDashoffset: 0 },
          ],
          late,
        )
        const [one, two] = stage.current.querySelectorAll(`.ends > g[data-l="${id}"] circle`),
          shows = [{ opacity: 0 }, { opacity: 1 }]
        one?.animate(shows, { ...late, duration: 160 })
        two?.animate(shows, { ...late, duration: 160, delay: 560 })
        stage.current.querySelector(`:scope > .word[data-id="${id}"]`)?.animate(shows, { ...late, delay: 460, duration: 260 })
      }
  })
  useLayoutEffect(() => {
    draw(web.current.last ? 0.001 : 0, performance.now() < web.current.till)
    weave()
  })
  /* somebody asked for one of them */
  useEffect(() => {
    if (way.gaze && now.current.L[way.gaze]) {
      const id = way.gaze
      way.gaze = undefined
      face(id, true)
      setTimeout(
        () =>
          el(id)
            ?.querySelector('.lies')
            .animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }], { duration: 520, easing: 'ease-in-out' }),
        380,
      )
    }
  })

  /* ---- something new ---- */
  /** From now on everything stays where it is. */
  const settle = () => {
    const { L, things } = now.current
    for (const t of things) if (!t.fixed && t.p.x == null) G.change(t.id, { x: L[t.id].x, y: L[t.id].y })
  }
  const middle = () => {
    const { W, H } = now.current,
      r = desk.current.getBoundingClientRect()
    return spot(r.left + W / 2, r.top + H * 0.44)
  }
  const room = (w, h, near = middle()) => free(Object.values(now.current.L), w, h, near, now.current.wide),
    over = () => now.current.at.desk || undefined
  const put = (text, near, more) => {
    settle()
    const t = { ...asThing({ id: '', text, ...more }), inside: [] },
      s = sizeOf(t),
      p = near?.at
        ? { x: Math.round(near.at.x), y: Math.round(near.at.y) }
        : near?.sure
          ? { x: Math.round(near.x - s.w / 2), y: Math.round(near.y - s.h / 2) }
          : room(s.w, s.h, near)
    return G.add({ text, board, in: over(), ...p, ...more })
  }
  const news = (...l) => {
    if (!G.boards.has(board)) void G.board({ id: board, name: 'My board' })
    step(l.map(p => [p.id, { gone: true }]))
    return l[0]
  }
  /** Something new, where one is looking or where one has pointed. by: with what it will be joined. */
  const begin = (p, text = '', by, c) => {
    // Words begin right under the finger, a note lies around it.
    const s = p ? (c === LOOSE ? { x: p.x - 14, y: p.y - 27 } : { x: p.x - NOTE / 2, y: p.y - NOTE / 2 }) : room(NOTE, NOTE)
    typed.current = text
    setRun(text)
    setBar()
    setPicks([])
    shut(true)
    setDraft({ ...s, by, c })
    if (!p) {
      const c = cam.current,
        { W, H } = now.current,
        x = (s.x + NOTE / 2) * c.k + c.x,
        y = (s.y + NOTE / 2) * c.k + c.y
      if (x < 90 || x > W - 90 || y < top + 60 || y > H * 0.62) glide({ k: c.k, x: c.x + W / 2 - x, y: c.y + H * 0.42 - y })
    }
  }
  const wrote = (text, more) => {
    const d = now.current.draft,
      t = text?.trim(),
      e = stage.current.querySelector('.draft')
    typed.current = ''
    if (!t || !d) {
      setDraft()
      return
    }
    const p = put(t, d.c === LOOSE ? { at: d } : { x: d.x + NOTE / 2, y: d.y + NOTE / 2, sure: true }, d.c && { c: d.c }),
      l = d.by && G.papers.has(d.by) && G.join(d.by, p.id)
    news(p, ...(l ? [l] : []))
    if (e) from.current.set(p.id, e.getBoundingClientRect())
    if (l) web.current.bends.set(l.id, web.current.bends.get('draft') ?? slack(L[d.by], d))
    // On a small screen they can be wider than what one sees of the board.
    if (d.c === LOOSE) {
      const { w } = sizeOfWords(t),
        k = Math.min(cam.current.k, (W - 24) / w)
      if (k < cam.current.k) glide({ k, x: 12 - d.x * k, y: cam.current.y + d.y * (cam.current.k - k) }, 380)
    }
    // Tab goes on with another one, joined with this one.
    setDraft(
      more && !touch
        ? {
            by: p.id,
            c: d.c,
            ...free([...Object.values(now.current.L), { ...d, w: NOTE, h: NOTE }], NOTE, NOTE, {
              x: d.x + NOTE * 1.5 + GAP,
              y: d.y + NOTE / 2,
            }),
            n: (d.n ?? 0) + 1,
          }
        : undefined,
    )
  }
  const pictures = async (files, near) => {
    const l = []
    for (const f of files)
      try {
        l.push(put(await shrunk(f), near && !l.length ? { ...near, sure: true } : near))
        await new Promise(ok => setTimeout(ok, 30))
      } catch {
        ui.say('That is no picture this browser can read')
      }
    if (!l.length) return
    news(...l)
    setTimeout(() => shown(l.at(-1).id), 60)
  }
  /** Moves the board just so far that all of something can be seen. */
  const shown = id => {
    const b = now.current.L[id],
      c = cam.current,
      { W, H } = now.current,
      by = (a, size, from, to) => (a < from || size > to - from ? a - from : a + size > to ? a + size - to : 0)
    if (b) ui.nudge(by(b.x * c.k + c.x, b.w * c.k, 16, W - 16), by(b.y * c.k + c.y, b.h * c.k, top + 8, H - 24), 380)
  }
  /** A picture given while one writes lies beside it, or in its place when there is nothing written yet. */
  const beside = files => {
    const { edit, L } = now.current,
      e = stage.current.querySelector('.writes'),
      r = e.querySelector('.lies').getBoundingClientRect(),
      a = spot(r.left, r.top),
      b = spot(r.right, r.bottom),
      empty = !edit && !e.querySelector('.ProseMirror').textContent.trim(),
      x = edit ? L[edit].x + L[edit].w / 2 : (a.x + b.x) / 2
    document.activeElement?.blur()
    void pictures(files, { x, y: empty ? a.y + 60 : b.y + 150 })
  }
  /** What was copied somewhere else. Only a page that came over https may ask for it, and otherwise the finger does: held where one writes, it offers to paste. */
  const pasted = async p => {
    if (!navigator.clipboard?.read) {
      begin(p, '', undefined, LOOSE)
      return
    }
    try {
      const l = await navigator.clipboard.read(),
        pics = l.flatMap(i =>
          i.types
            .filter(t => t.startsWith('image/'))
            .slice(0, 1)
            .map(t => i.getType(t)),
        )
      if (pics.length) {
        await pictures(await Promise.all(pics), p)
        return
      }
      const i = l.find(i => i.types.includes('text/plain')),
        words = i && (await (await i.getType('text/plain')).text()).trim()
      if (words) news(put(words, p && { ...p, sure: true }, plainly(words)))
      else ui.say('There is nothing to paste')
    } catch (e) {
      ui.say(e.name === 'NotAllowedError' ? 'You can also hold where you write, and paste' : 'There is nothing to paste')
    }
  }
  /** With a finger words are only words, with nothing under them, if they are not a whole page. */
  const plainly = text => (touch && kindOf({ text }) === 'note' ? { c: LOOSE } : undefined)
  if (!under)
    Object.assign(ui, {
      make: (what, p, c) => {
        if (what === 'note') begin(p, '', undefined, c)
        else if (what === 'paper') ui.go({ open: news(put('## ', p && { ...p, sure: true })).id })
        else void choosePicture(true).then(l => pictures(l, p))
      },
      /** All that can be new, in a row: at the hand, where it will lie then, or under the plus. */
      offer: at => {
        const m = at ? undefined : mouse.current,
          on = m && document.elementFromPoint(m.x, m.y),
          p = on?.closest('.desk') && !on.closest('.thing, .word') ? spot(m.x, m.y) : undefined,
          x = m ? m.x : innerWidth / 2,
          y = m ? m.y : innerHeight * 0.44
        shut(true)
        setBar()
        choose(
          [
            ...tones(c => ui.make('note', p, c)),
            { name: 'Only words', sign: 'words', go: () => ui.make('note', p, LOOSE) },
            { name: 'Paper', sign: 'paper', go: () => ui.make('paper', p) },
            { name: 'Picture', sign: 'picture', go: () => ui.make('picture', p) },
            ...(touch ? [{ name: 'Paste', sign: 'paste', go: () => void pasted(p) }] : []),
          ],
          e => {
            atHand(e, at ?? new DOMRect(x, y - 6, 0, 12), !at)
            if (!at) e.firstChild.style.transformOrigin = '50% 100%'
          },
        )
      },
      nudge: (dx, dy, ms = 140) => {
        const c = cam.current
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) glide({ ...c, x: c.x - dx, y: c.y - dy }, ms)
      },
    })
  ui.cam = () => cam.current
  const joined = (a, b) => {
    if (a === b) return
    const had = G.line(a, b),
      l = had ?? G.join(a, b)
    if (!had) {
      news(l)
      grows(l.id)
    }
    return l
  }

  /* ---- opening ---- */
  const open = (t, target) => {
    setBar()
    setPicks([])
    shut(true)
    if (viewPicture(target, t.p)) return
    if (t.kind === 'folder' && !t.big) ui.go({ desk: t.id })
    else if (t.kind === 'note') setEdit(t.id)
    else ui.go({ open: t.p.id })
  }
  const barAt = (id, p) => {
    const r = p ?? el(id)?.getBoundingClientRect()
    if (r) setBar({ id, x: r.left + r.width / 2, y: r.top, low: r.bottom })
  }
  const point = e => new DOMRect(e.clientX, e.clientY - 6, 0, 12)

  /* ---- a folder one points at shows what is in it ---- */
  const unfold = t => {
    // As large on the screen as it can be read, however far away one is.
    const kk = cam.current.k,
      z = Math.max(1, 0.86 / kk),
      r = desk.current.getBoundingClientRect(),
      by = p => ({ x: p.x / z, y: p.y / z }),
      o = now.current.L[t.id],
      b = { x: o.x / z, y: o.y / z, w: o.w / z, h: o.h / z },
      a = by(spot(r.left, r.top + 62)),
      e = by(spot(r.left + W, r.top + H - 14)),
      inside = t.inside.map(asThing)
    let pics = inside.filter(i => i.kind === 'picture')
    if (!pics.length)
      pics = picturesOf(t.p.text)
        .slice(0, 4)
        .map((pic, n) => ({ id: `${t.id}:${n}`, p: t.p, kind: 'picture', pic, ratio: pic.w / pic.h, part: true }))
    const right = e.x - b.x - b.w,
      left = b.x - a.x,
      way = right >= left ? 1 : -1,
      room = Math.max(right, left) - 34,
      sheets = inside.filter(i => i.kind === 'paper' || i.kind === 'folder'),
      notes = inside.filter(i => i.kind === 'note'),
      items = []
    const w = Math.min(196, Math.max(150, (room - 96) / Math.min(5, Math.max(3, sheets.length)))),
      hi = (w * 4) / 3,
      some = sheets.slice(0, Math.max(1, Math.floor(room / (w + 10)))),
      high = 0.96 * w
    let x = 18
    const rowY = pics.length ? high + 14 : 0
    for (const p of pics) {
      const pw = Math.round(Math.min(high * 1.5, Math.max(high * 0.66, high * p.ratio)))
      if (x + pw > room + 20) break
      items.push({ t: p, x, y: 0, w: pw, h: high, turn: turnOf(p.id, 1) })
      x += pw + 10
    }
    some.forEach((s, n) => items.push({ t: s, x: 18 + n * (w + 10), y: rowY + n * n * 1.6, w, h: hi, turn: n * 0.95 }))
    const low = rowY + (some.length ? hi + 16 : 0),
      size = 116
    notes
      .slice(0, Math.max(1, Math.floor(room / (size + 10))))
      .forEach((s, n) =>
        items.push({ t: s, x: 18 + n * (size + 10), y: low + n * n * 1.4, w: size, h: size, turn: turnOf(s.id, 2.4) }),
      )
    if (!items.length) return
    const wide = Math.max(...items.map(i => i.x + i.w)),
      tall = Math.max(...items.map(i => i.y + i.h)),
      y = Math.max(a.y, Math.min(e.y - tall, b.y - rowY + (some.length ? (b.h - hi) / 2 : 0))),
      left0 = way > 0 ? b.x + b.w : b.x - wide - 18
    setFan({
      id: t.id,
      z,
      box: b,
      x: left0,
      y,
      wide: wide + 18,
      tall,
      items: items.map(i => ({ ...i, x: way > 0 ? i.x : wide - i.x - i.w, turn: way > 0 ? i.turn : -i.turn })),
      dots: way > 0 ? Math.max(...items.filter(i => i.y === rowY || i.t.kind !== 'picture').map(i => i.x + i.w)) : 0,
      rest: some.length ? rowY + (some.length - 1) ** 2 * 1.6 + hi - 16 : (notes.length ? low + size : rowY) - 20,
    })
  }
  const shut = at => {
    clearTimeout(soon.current)
    soon.current = 0
    if (now.current.fan) setFan(at ? undefined : f => f && { ...f, over: true })
  }
  const points = e => {
    if (e.pointerType === 'mouse') mouse.current = { x: e.clientX, y: e.clientY }
    if (
      e.pointerType !== 'mouse' ||
      hand.current ||
      now.current.under ||
      now.current.edit ||
      now.current.draft ||
      now.current.bar
    )
      return
    const on = e.target.closest('.things > .thing')?.dataset.id
    for (const g of stage.current.querySelectorAll('.lines > g[data-l]'))
      g.toggleAttribute('data-lit', !!on && (g.dataset.a === on || g.dataset.b === on))
    const id = !now.current.joins && e.target.closest('.things > .thing.folder')?.dataset.id,
      f = now.current.fan
    if (f && !f.over) {
      const q = spot(e.clientX, e.clientY),
        p = { x: q.x / f.z, y: q.y / f.z },
        b = f.box,
        in1 = p.x > b.x - 12 && p.x < b.x + b.w + 30 && p.y > b.y - 12 && p.y < b.y + b.h + 12,
        in2 = p.x > f.x - 24 && p.x < f.x + f.wide + 24 && p.y > f.y - 24 && p.y < f.y + f.tall + 24
      if (in1 || in2) {
        clearTimeout(soon.current)
        soon.current = 0
        return
      }
      soon.current ||= setTimeout(() => shut(), 130)
      return
    }
    if (rimAt(e)) {
      clearTimeout(hold.current)
      hold.id = undefined
      return
    }
    if (hold.id === id) return
    hold.id = id
    clearTimeout(hold.current)
    if (id)
      hold.current = setTimeout(
        () => {
          const t = thing(id)
          if (t && hold.id === id && !hand.current && t.inside.length) unfold(t)
        },
        f?.over ? 60 : 240,
      )
  }

  /* ---- a dot runs along the rim of whatever one is near. A line is pulled out of it ---- */
  const knobOff = () => {
    if (at1.current) {
      at1.current = undefined
      knob.current?.removeAttribute('data-on')
    }
  }
  const rimAt = e => {
    const { L, things, joins } = now.current,
      c = cam.current,
      p = spot(e.clientX, e.clientY),
      reach = 15 / c.k,
      deep = Math.min(9 / c.k, 24)
    let hit
    if (joins || e.target.closest('.more, .grip, .pill, .word')) {
      knobOff()
      return
    }
    for (const t of things) {
      const b = L[t.id]
      if (p.x < b.x - reach || p.x > b.x + b.w + reach || p.y < b.y - reach || p.y > b.y + b.h + reach) continue
      const inside = p.x > b.x + deep && p.x < b.x + b.w - deep && p.y > b.y + deep && p.y < b.y + b.h - deep
      hit = inside ? undefined : { id: t.id, b }
    }
    if (!hit) {
      knobOff()
      return
    }
    const { b } = hit
    let x = Math.min(b.x + b.w, Math.max(b.x, p.x)),
      y = Math.min(b.y + b.h, Math.max(b.y, p.y))
    const d = [x - b.x, b.x + b.w - x, y - b.y, b.y + b.h - y],
      n = d.indexOf(Math.min(...d))
    if (n === 0) x = b.x
    else if (n === 1) x = b.x + b.w
    else if (n === 2) y = b.y
    else y = b.y + b.h
    at1.current = { id: hit.id, x, y }
    const s = knob.current
    s.style.translate = `${x}px ${y}px`
    s.toggleAttribute('data-on', true)
    return true
  }

  /* ---- hands ---- */
  const two = () => {
    const [a, b] = [...fingers.current.values()]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
  }
  const drop = () => {
    const g = hand.current
    hand.current = undefined
    clearTimeout(g?.wait)
    clearTimeout(g?.rests)
    g?.els?.forEach(n => n.style.removeProperty('--sway'))
    clearTimeout(g?.dwell)
    desk.current.classList.remove('pans')
    web.current.off.clear()
    setAim()
    return g
  }
  const down = e => {
    if (e.target.closest('.write, .more, .pill, .away, input')) return
    const finger = e.pointerType !== 'mouse',
      e2 = e.target.closest('.thing'),
      t = e2 && !e2.closest('.fan') ? thing(e2.dataset.id) : undefined
    cancelAnimationFrame(glides.current)
    clearTimeout(hold.current)
    if (finger) {
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (fingers.current.size === 2) {
        const g = hand.current
        if (g?.moving && g.ids) return
        if (g) {
          clearTimeout(g.wait)
          drop()
        }
        setBar()
        hand.current = { two: two(), cam: cam.current, moving: true }
        return
      }
      if (fingers.current.size > 2) return
    }
    if (e.button === 2 || (e.button === 1 && finger)) return
    if (now.current.bar && !e.target.closest('.lines')) setBar()
    const base = {
      x: e.clientX,
      y: e.clientY,
      cam: cam.current,
      finger,
      any: !!e2,
      last: [e.clientX, e.clientY, performance.now(), 0, 0],
    }
    const c = cam.current,
      q = spot(e.clientX, e.clientY),
      dot =
        finger &&
        !e2?.closest('.fan') &&
        web.current.ends
          ?.map(p => ({ ...p, d: Math.hypot(p.x - q.x, p.y - q.y) * c.k }))
          .filter(p => p.d < 24 && p.id === now.current.bar?.id)
          .sort((a, b) => a.d - b.d)[0]
    if (dot) at1.current = dot
    if (e.button === 1) {
      e.preventDefault()
      hand.current = base
    } else if (dot || (!finger && at1.current)) hand.current = { ...base, knob: at1.current, t }
    else if (e.target.closest('.grip') && t) hand.current = { ...base, grip: t, s: t.p.s ?? 1 }
    else hand.current = { ...base, t, lasso: !finger && !e2 && e.shiftKey, more: e.shiftKey }
    if (finger && t)
      hand.current.wait = setTimeout(() => {
        const g = hand.current
        if (g && !g.moving && g.t) {
          g.held = true
          navigator.vibrate?.(8)
          el(g.t.id)
            ?.querySelector('.lies')
            .animate([{ scale: 1 }, { scale: 1.05 }], { duration: 160, fill: 'forwards', easing: EASE })
        }
      }, 300)
  }
  const drag = e => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = hand.current
    if (!g) {
      if (now.current.joins && e.pointerType === 'mouse') follow(e)
      return
    }
    if (g.two) {
      if (fingers.current.size < 2) return
      const n = two(),
        f = Math.min(4 / g.cam.k, Math.max(0.08 / g.cam.k, n.d / g.two.d))
      look({ k: g.cam.k * f, x: n.x - (g.two.x - g.cam.x) * f, y: n.y - (g.two.y - g.cam.y) * f })
      return
    }
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y,
      { k } = cam.current
    if (!g.moving) {
      if (Math.hypot(dx, dy) < (g.finger ? 7 : 4)) return
      clearTimeout(g.wait)
      g.moving = true
      shut(true)
      setEdit('')
      desk.current.setPointerCapture?.(e.pointerId)
      if (g.knob) {
        g.pull = { id: g.knob.id }
        web.current.bends.delete('pull')
        knobOff()
        setAim({ pull: true })
      } else if (g.t && (!g.finger || g.held)) {
        const { picks } = now.current
        g.ids = picks.includes(g.t.id) ? picks : [g.t.id]
        g.els = g.ids.map(el).filter(Boolean)
        for (const n of g.els) n.toggleAttribute('data-carried', true)
        if (!picks.includes(g.t.id)) setPicks([])
      } else if (!g.grip && !g.lasso) desk.current.classList.add('pans')
    }
    if (g.grip) {
      g.from ??= now.current.L[g.grip.id].w
      const s = (g.s * (g.from + dx / k)) / g.from
      g.n = +Math.min(4, Math.max(0.5, Math.abs(s - 1) < 0.03 ? 1 : s)).toFixed(3)
      setGrown({ id: g.grip.id, s: g.n })
      return
    }
    if (g.lasso) {
      const a = spot(Math.min(g.x, e.clientX), Math.min(g.y, e.clientY)),
        z = spot(Math.max(g.x, e.clientX), Math.max(g.y, e.clientY)),
        hit = now.current.things
          .filter(t => {
            const b = now.current.L[t.id]
            return !t.fixed && b.x < z.x && b.x + b.w > a.x && b.y < z.y && b.y + b.h > a.y
          })
          .map(t => t.id)
      setAim({ lasso: { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y } })
      if (String(hit) !== String(now.current.picks)) setPicks(hit)
      return
    }
    if (g.pull) {
      follow(e)
      return
    }
    if (!g.ids) {
      const t = performance.now(),
        [lx, ly, lt] = g.last,
        d = Math.max(1, t - lt)
      g.last = [e.clientX, e.clientY, t, (e.clientX - lx) / d, (e.clientY - ly) / d]
      look({ k, x: g.cam.x + dx, y: g.cam.y + dy })
      return
    }
    // What is carried goes where the hand goes, and its lines swing after it.
    const x = (dx + g.cam.x - cam.current.x) / k,
      y = (dy + g.cam.y - cam.current.y) / k
    g.by = { x, y }
    const pace = e.clientX - (g.px ?? e.clientX)
    g.px = e.clientX
    g.sway = (g.sway ?? 0) * 0.8 + pace * 0.2
    const hang = v =>
      g.els.forEach(n =>
        n.style.setProperty(
          '--sway',
          `${(Math.max(-1, Math.min(1, v / 11)) * (n.classList.contains('note') ? 13 : 4)).toFixed(1)}deg`,
        ),
      )
    hang(g.sway)
    clearTimeout(g.rests)
    g.rests = setTimeout(() => {
      g.sway = 0
      hang(0)
    }, 70)
    for (const n of g.els) n.style.translate = `${x}px ${y}px`
    for (const id of g.ids) web.current.off.set(id, g.by)
    weave()
    // Held still over something it goes into it. Over the way back it goes up.
    const under = document.elementsFromPoint(e.clientX, e.clientY),
      out = at.desk && under.some(n => n.closest?.('.up')),
      o = !out && under.map(n => n.closest?.('.things > .thing')).find(n => n && !g.ids.includes(n.dataset.id)),
      t = o && thing(o.dataset.id),
      id = out ? 'out' : t && !t.big ? t.id : undefined,
      still = Math.hypot(e.clientX - (g.wx ?? -99), e.clientY - (g.wy ?? -99)) < 5
    if (id !== g.on) {
      clearTimeout(g.dwell)
      g.on = id
      g.to = undefined
      setAim()
      g.wx = undefined
    }
    if (id && !g.to && (g.wx === undefined || !still)) {
      g.wx = e.clientX
      g.wy = e.clientY
      clearTimeout(g.dwell)
      g.dwell = setTimeout(
        () => {
          g.to = out ? { id: homeOf(G.papers.get(at.desk)), out: true } : { id }
          setAim({ id, out, by: g.t.id, says: out ? 'Take it out' : 'Put in' })
        },
        out ? 0 : t.kind === 'folder' ? 130 : 420,
      )
    }
  }
  /** The end of a line that is being pulled goes with the hand, and holds on to whatever is under it. */
  const follow = e => {
    const g = hand.current ?? {},
      id = g.pull?.id ?? now.current.joins,
      n = document
        .elementsFromPoint(e.clientX, e.clientY)
        .map(n => n.closest?.('.things > .thing'))
        .find(n => n && n.dataset.id !== id),
      over = n?.dataset.id
    if (g.pull) {
      g.pull.at = spot(e.clientX, e.clientY)
      if (g.pull.over !== over) {
        g.pull.over = over
        setAim({ pull: true, id: over })
      }
      weave()
    } else setAim(a => (a?.id === over ? a : over && { id: over }))
  }
  const up = e => {
    fingers.current.delete(e.pointerId)
    const g = hand.current
    if (!g) return
    if (g.two) {
      if (!fingers.current.size) {
        drop()
        hold.skip = true
        setTimeout(() => {
          hold.skip = false
        }, 60)
      }
      return
    }
    drop()
    if (!g.moving) {
      el(g.t?.id ?? '')
        ?.querySelector('.lies')
        .getAnimations()
        .forEach(a => a.effect.getTiming().fill === 'forwards' && a.cancel())
      if (g.held) {
        barAt(g.t.id)
        hold.skip = true
        setTimeout(() => {
          hold.skip = false
        }, 60)
      }
      return
    }
    hold.skip = true
    setTimeout(() => {
      hold.skip = false
    }, 60)
    if (g.grip) {
      settle()
      if (g.n) change(g.grip.id, { s: g.n === 1 ? null : g.n })
      setGrown()
      weave(300)
      return
    }
    if (g.lasso) return
    if (g.pull) {
      const { id, at: p, over } = g.pull
      if (e.type === 'pointercancel' || !p) return
      const b = web.current.bends.get('pull')
      if (over) {
        const had = G.line(id, over),
          l = joined(id, over)
        if (!had && b) {
          web.current.bends.set(l.id, b)
          weave(60)
        }
      } else {
        if (b) web.current.bends.set('draft', b)
        begin(p, '', id)
      }
      return
    }
    if (!g.ids) {
      // A finger that lets go while it moves gives the board a push.
      let [, , t, vx, vy] = g.last
      if (!g.finger || performance.now() - t > 60 || calm() || Math.hypot(vx, vy) < 0.12) return
      let last = performance.now()
      const go = n => {
        const d = Math.min(32, n - last)
        last = n
        vx *= 0.9965 ** d
        vy *= 0.9965 ** d
        const c = cam.current
        look({ k: c.k, x: c.x + vx * d, y: c.y + vy * d })
        if (Math.hypot(vx, vy) > 0.02) glides.current = requestAnimationFrame(go)
      }
      glides.current = requestAnimationFrame(go)
      return
    }
    const rects = g.els.map(n => n.getBoundingClientRect())
    for (const n of g.els) {
      n.removeAttribute('data-carried')
      n.querySelector('.lies')
        .getAnimations()
        .forEach(a => a.effect.getTiming().fill === 'forwards' && a.cancel())
    }
    // It is not the one the keys mean, only because it was carried.
    document.activeElement?.closest('.things > .thing')?.blur()
    if (e.type === 'pointercancel') {
      g.els.forEach((n, i) => {
        n.style.translate = ''
        move(n, rects[i], cam.current.k, { ms: 420 })
      })
      weave(440)
      return
    }
    settle()
    if (g.to) {
      const goal = g.to.out ? document.querySelector('.up').getBoundingClientRect() : el(g.to.id).getBoundingClientRect(),
        name = !g.to.out && labelOf(thing(g.to.id)),
        l = []
      g.els.forEach((n, i) => {
        const c = n.cloneNode(true)
        c.querySelector('.says')?.remove()
        c.style.translate = ''
        stage.current.append(c)
        const s = c.getBoundingClientRect(),
          k = cam.current.k
        c.style.translate = `${(rects[i].left - s.left) / k}px ${(rects[i].top - s.top) / k}px`
        c.style.pointerEvents = 'none'
        c.style.zIndex = 21
        void swallow(c, c.getBoundingClientRect(), goal, 300).finished.then(
          () => c.remove(),
          () => c.remove(),
        )
        n.style.translate = ''
      })
      weave(320)
      try {
        for (const id of g.ids) l.push([id, G.change(id, { in: g.to.id || null, x: null, y: null })])
      } catch (e) {
        wrong(e)
      }
      // What has just become a folder is larger than it was, and stays where it is all the same.
      const t = !g.to.out && l.length && thing(g.to.id)
      if (t && t.kind !== 'folder') {
        const b = now.current.L[t.id],
          n = sizeOf({ ...t, kind: 'folder' })
        l.push([t.id, G.change(t.id, { x: Math.round(b.x + (b.w - n.w) / 2), y: Math.round(b.y + (b.h - n.h) / 2) })])
      }
      step(l)
      setPicks([])
      if (l.length) ui.say(g.to.out ? 'Taken out' : `Put into ${name}`, undo)
      return
    }
    const l = []
    g.ids.forEach((id, i) => {
      const t = thing(id),
        b = now.current.L[id]
      if (!t || !b) return
      const p = { x: Math.round(b.x + g.by.x), y: Math.round(b.y + g.by.y) }
      l.push([id, G.change(id, t.fixed ? { ox: p.x, oy: p.y } : p)])
      g.els[i].style.translate = ''
      seen.current?.set(id, { ...b, ...p })
    })
    step(l)
    again(n => n + 1)
  }
  /** Two short touches on the empty board, as with a mouse. A phone gives its keyboard only to the finger itself. */
  const tapped = e => {
    if (e.pointerType === 'mouse' || e.target.closest('.thing, .pill, .word, .hit, .away, .empty :is(button, a)')) return
    const t = tap.current
    tap.current = { x: e.clientX, y: e.clientY, at: performance.now() }
    if (t && performance.now() - t.at < 330 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 28) {
      tap.current = undefined
      born.current = performance.now()
      begin(spot(e.clientX, e.clientY), '', undefined, LOOSE)
    }
  }
  const click = e => {
    if (hold.skip || e.target.closest('.write, .more, .pill, .away, input')) return
    const link = document.elementFromPoint(e.clientX, e.clientY)?.closest('.desk a')
    if (link) e.preventDefault()
    if (link && !link.closest('.thing')) return
    const n = e.target.closest('.thing'),
      line = e.target.closest('.hit, .word')
    if (!n && !line) {
      setBar()
      setEdit('')
      setPicks([])
      setJoins('')
      return
    }
    if (line) {
      const id = line.dataset.id
      if (now.current.lines.find(l => l.id === id)?.own) {
        setPicks([])
        barAt(id, point(e))
      }
      return
    }
    if (n.closest('.fan')) {
      const i = now.current.fan.items.find(i => i.t.id === n.dataset.id),
        folder = now.current.fan.id
      if (!i) return
      if (viewPicture(e.target, i.t.p)) {
        shut(true)
        return
      }
      if (i.t.part) ui.go({ desk: folder })
      else if (i.t.kind === 'folder') ui.go({ desk: i.t.id })
      else if (i.t.kind === 'note') {
        way.gaze = i.t.id
        ui.go({ desk: folder })
      } else ui.go({ desk: folder, open: i.t.id })
      return
    }
    const t = thing(n.dataset.id)
    if (!t) return
    if (now.current.joins) {
      const a = now.current.joins
      setJoins('')
      setAim()
      joined(a, t.id)
      return
    }
    if (e.shiftKey) {
      if (!t.fixed) setPicks(l => (l.includes(t.id) ? l.filter(x => x !== t.id) : [...l, t.id]))
      return
    }
    // A link on it is one as soon as one can read it. Seen from afar it is part of the whole.
    if (link && link.getClientRects()[0]?.height >= 14 && ui.follow(link.getAttribute('href'))) return
    open(t, e.target)
  }
  const wheel = e => {
    if (e.target.closest('.offers')) return
    e.preventDefault()
    if (now.current.under) return
    cancelAnimationFrame(glides.current)
    shut(true)
    const by = e.deltaMode ? 16 : 1,
      r = desk.current.getBoundingClientRect()
    if (e.ctrlKey || e.metaKey)
      zoomTo(
        cam.current.k * Math.exp(-Math.max(-60, Math.min(60, e.deltaY * by)) * 0.0085),
        e.clientX - r.left,
        e.clientY - r.top,
      )
    else {
      const c = cam.current,
        side = e.shiftKey && !e.deltaX
      look({ k: c.k, x: c.x - (side ? e.deltaY : e.deltaX) * by, y: c.y - (side ? 0 : e.deltaY) * by })
    }
  }
  useEffect(() => {
    const d = desk.current,
      leave = () => {
        clearTimeout(hold.current)
        hold.id = undefined
        knobOff()
        if (now.current.fan) soon.current ||= setTimeout(() => shut(), 130)
      },
      still = () => {
        if (d.scrollTop || d.scrollLeft) d.scrollTo(0, 0)
      }
    d.addEventListener('wheel', wheel, { passive: false })
    d.addEventListener('pointerleave', leave)
    d.addEventListener('scroll', still)
    const key = e => {
      if (
        now.current.under ||
        document.querySelector('.panel') ||
        e.target.closest('input, textarea, .write') ||
        e.defaultPrevented
      )
        return
      const on = document.activeElement?.closest?.('.things > .thing')?.dataset.id,
        t = on && thing(on),
        { picks, W, H } = now.current,
        cmd = e.metaKey || e.ctrlKey
      if (e.key === 'Escape' && (now.current.bar || now.current.fan || picks.length || now.current.joins)) {
        e.preventDefault()
        setBar()
        shut()
        setPicks([])
        setJoins('')
        setAim()
        return
      }
      if (cmd && (e.key === '=' || e.key === '+' || e.key === '-')) {
        e.preventDefault()
        const c = cam.current,
          k = Math.min(4, Math.max(0.08, c.k * (e.key === '-' ? 1 / 1.35 : 1.35))),
          f = k / c.k
        glide({ k, x: W / 2 - (W / 2 - c.x) * f, y: H / 2 - (H / 2 - c.y) * f }, 260, true)
        return
      }
      if (cmd && e.key === '0') {
        e.preventDefault()
        glide(whole(true))
        return
      }
      if (cmd && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        setPicks(now.current.things.filter(t => !t.fixed).map(t => t.id))
        return
      }
      if (cmd && e.key.toLowerCase() === 'g' && picks.length > 1) {
        e.preventDefault()
        hands.current.together(picks)
        return
      }
      if (cmd && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        const one = now.current.bar?.id ?? on
        if (picks.length === 2) {
          hands.current.joined(...picks)
          setPicks([])
        } else if (one) {
          setBar()
          setJoins(one)
        }
        return
      }
      if (cmd || e.altKey) return
      if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        const way = e.key.slice(5).toLowerCase()
        if (picks.length) {
          const n = e.shiftKey ? 40 : 8,
            dx = way === 'left' ? -n : way === 'right' ? n : 0,
            dy = way === 'up' ? -n : way === 'down' ? n : 0
          settle()
          step(
            picks.map(id => {
              const b = now.current.L[id],
                p = { x: b.x + dx, y: b.y + dy }
              seen.current?.set(id, { ...b, ...p })
              return [id, G.change(id, p)]
            }),
          )
        } else go(way, on)
      } else if ((e.key === 'Enter' || e.key === ' ') && t) {
        e.preventDefault()
        if (now.current.joins) {
          joined(now.current.joins, t.id)
          setJoins('')
        } else open(t, t.kind === 'picture' ? el(t.id)?.querySelector('.photo') : null)
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && (picks.length || (t && !t.fixed))) {
        e.preventDefault()
        takeAway(picks.length ? picks : [t.id])
      } else if (e.key === ' ' && !e.repeat && !e.target.closest('button')) {
        e.preventDefault()
        ui.offer()
      } else if (e.key.length === 1 && e.key !== ' ' && !e.target.closest('button')) {
        e.preventDefault()
        begin(undefined, e.key)
      }
    }
    const go = (way, on) => {
      const l = Object.entries(now.current.L),
        a = now.current.L[on],
        c = b => [b.x + b.w / 2, b.y + b.h / 2]
      if (!a) {
        el(now.current.things[0]?.id ?? '')?.focus({ preventScroll: true })
        return
      }
      const [x, y] = c(a),
        hit = l
          .filter(([id]) => id !== on)
          .map(([id, b]) => {
            const [p, q] = c(b),
              dx = p - x,
              dy = q - y,
              f = way === 'left' ? -dx : way === 'right' ? dx : way === 'up' ? -dy : dy,
              s = way === 'left' || way === 'right' ? Math.abs(dy) : Math.abs(dx)
            return [id, f, f + 2.2 * s]
          })
          .filter(l => l[1] > 12)
          .sort((a, b) => a[2] - b[2])[0]
      if (hit) {
        el(hit[0])?.focus({ preventScroll: true })
        face(hit[0])
      }
    }
    const paste = e => {
      if (now.current.under || document.querySelector('.panel') || e.target.closest?.('input, textarea, .write')) return
      const g = givenIn(e.clipboardData)
      if (g.pictures.length) {
        e.preventDefault()
        void hands.current.pictures(g.pictures)
      } else if (g.words) {
        e.preventDefault()
        news(hands.current.put(g.words, undefined, plainly(g.words)))
      }
    }
    addEventListener('keydown', key)
    addEventListener('paste', paste)
    return () => {
      d.removeEventListener('wheel', wheel)
      d.removeEventListener('pointerleave', leave)
      d.removeEventListener('scroll', still)
      removeEventListener('keydown', key)
      removeEventListener('paste', paste)
      clearTimeout(hold.current)
      clearTimeout(soon.current)
    }
  }, [])
  const hands = useRef()
  hands.current = { pictures, put, joined, together: l => together(l) }
  useEffect(() => {
    if (under) {
      setBar()
      setEdit('')
      setDraft()
      setFan()
      setPicks([])
      setJoins('')
    }
  }, [under])

  /* ---- what can be done with one, or with several ---- */
  /** What is not there any more goes with a movement: a note is crumpled up, everything else fades. */
  const leave = (n, frames, ms) => {
    if (!n || calm()) return
    const c = n.cloneNode(true)
    c.removeAttribute('data-id')
    c.style.pointerEvents = 'none'
    c.style.zIndex = 21
    c.classList.remove('picked', 'on')
    stage.current.append(c)
    void c.animate(frames, { duration: ms, easing: 'cubic-bezier(.4, 0, .7, .4)', fill: 'forwards' }).finished.then(
      () => c.remove(),
      () => c.remove(),
    )
    return c
  }
  const crumple = id => {
    const n = el(id),
      t = thing(id)
    if (!n || t?.kind !== 'note' || t.p.c === LOOSE) {
      leave(
        n,
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'scale(.9)' },
        ],
        200,
      )
      return
    }
    const way = turnOf(id, 1) < 0 ? -1 : 1,
      c = leave(
        n,
        [
          { transform: 'none', opacity: 1 },
          { transform: `rotate(${way * 14}deg) scale(.62)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${way * 26}px, 10px) rotate(${way * 50}deg) scale(.34)`, opacity: 1, offset: 0.72 },
          { transform: `translate(${way * 46}px, 120px) rotate(${way * 130}deg) scale(.28)`, opacity: 0 },
        ],
        520,
      )
    c?.querySelector('.lies').animate(
      [
        { clipPath: 'polygon(0 0, 50% 0, 100% 0, 100% 50%, 100% 100%, 50% 100%, 0 100%, 0 50%)', filter: 'none' },
        {
          clipPath: 'polygon(14% 6%, 46% 17%, 93% 4%, 82% 47%, 97% 88%, 55% 79%, 9% 96%, 20% 52%)',
          filter: 'brightness(.94)',
          offset: 0.45,
        },
        { clipPath: 'polygon(20% 16%, 52% 7%, 84% 19%, 94% 53%, 80% 84%, 47% 94%, 17% 82%, 6% 47%)', filter: 'brightness(.88)' },
      ],
      { duration: 380, fill: 'forwards', easing: 'ease-in' },
    )
  }
  /** A sticker is put on with a thump, or taken off again. */
  const stick = (id, m) => {
    const had = thing(id).p.m === m
    if (had) {
      const s = el(id)?.querySelector('.sticker'),
        f = s && el(id).cloneNode(false)
      if (f) {
        f.append(s.cloneNode(true))
        stage.current.append(f)
        f.removeAttribute('data-id')
        f.className = 'thing'
        f.style.zIndex = 21
        void f.firstChild
          .animate(
            [
              { transform: 'none', opacity: 1 },
              { transform: 'translate(-16px, -26px) rotate(-40deg) scale(1.2)', opacity: 0 },
            ],
            { duration: calm() ? 1 : 260, easing: 'ease-in', fill: 'forwards' },
          )
          .finished.then(
            () => f.remove(),
            () => f.remove(),
          )
      }
    }
    change(id, { m: had ? null : m })
  }
  const stuck = useRef()
  useLayoutEffect(() => {
    const was = stuck.current
    stuck.current = new Map(things.map(t => [t.id, t.p.m]))
    if (!was || calm()) return
    for (const t of things)
      if (t.p.m && was.has(t.id) && was.get(t.id) !== t.p.m) {
        const e = el(t.id)
        e?.querySelector('.sticker')?.animate(
          [{ scale: 2.3, opacity: 0 }, { scale: 0.86, opacity: 1, offset: 0.5 }, { scale: 1.1, offset: 0.75 }, { scale: 1 }],
          { duration: 420, easing: 'ease-out' },
        )
        e?.querySelector('.lies').animate([{ scale: 1 }, { scale: 0.965 }, { scale: 1 }], {
          duration: 240,
          delay: 170,
          easing: 'ease-out',
        })
      }
  })
  const lineUp = ids => {
    settle()
    const { L, things } = now.current,
      box = id => ({ id, c: G.papers.get(id).c, ...L[id] }),
      at = even(
        ids.map(box),
        things.filter(t => !ids.includes(t.id)).map(t => L[t.id]),
      )
    step(ids.map(id => [id, G.change(id, at[id])]))
  }
  const takeAway = ids => {
    ids.forEach(crumple)
    setPicks([])
    step(ids.map(id => [id, G.change(id, { gone: true })]))
    ui.say('Taken away', undo)
  }
  const together = ids => {
    settle()
    const b = hull(ids.map(id => now.current.L[id])),
      m = mid(b),
      f = G.add({ text: '## ', board, in: over(), x: Math.round(m.x - 102), y: Math.round(m.y - 136) }),
      goal = { left: 0, top: 0 },
      r = desk.current.getBoundingClientRect(),
      c = cam.current
    goal.left = f.x * c.k + c.x + r.left
    goal.top = f.y * c.k + c.y + r.top
    goal.width = 204 * c.k
    goal.height = 272 * c.k
    for (const id of ids) {
      const n = el(id).cloneNode(true)
      stage.current.append(n)
      void swallow(n, n.getBoundingClientRect(), goal, 320).finished.then(
        () => n.remove(),
        () => n.remove(),
      )
    }
    setPicks([])
    step([...ids.map(id => [id, G.change(id, { in: f.id, x: null, y: null })]), [f.id, { gone: true }]].reverse())
    setTimeout(() => setEdit(f.id), 60)
  }
  /** A page has to lie on something: only a note can do without a paper. */
  const colour = (ids, c) =>
    step(ids.filter(id => c !== LOOSE || thing(id)?.kind === 'note').map(id => [id, G.change(id, { c: c || null, as: '' })]))

  /** The colours, under the note one is writing. */
  const colours = (r, go, c) =>
    choose(tones(go), e => atHand(e, new DOMRect(r.left + r.width / 2, r.top, 0, r.height), true), { on: c > 5 ? 0 : (c ?? 0) })
  const Thing = (t, b, more = {}) => {
    const p = t.p,
      aimed = aim?.id === t.id && !more.in,
      held = aim?.by === t.id && !more.in,
      writes = edit === t.id && !t.big && !more.in,
      folder = t.kind === 'folder' && !t.big,
      words = writes && t.kind === 'note' && p.c === LOOSE
    return html`<div key=${more.key ?? t.id} class=${cls('thing', t.big ? 'paper big' : t.kind, toneOf(p), aimed && 'aimed', held && aim.out && 'as-out', (bar?.id === t.id || joins === t.id) && 'on', picks.includes(t.id) && !more.in && 'picked', lifted === p.id && !more.in && 'lifted', more.in && 'fanned', fan && !fan.over && fan.id === t.id && 'held', writes && !folder && 'writes', words && runs(run || p.text).large && 'large')} data-id=${t.id} tabindex=${more.in ? -1 : 0} role="button" aria-label=${labelOf(t)}
      style=${{ left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`, '--turn': `${more.turn ?? (t.kind === 'note' && p.c !== LOOSE ? turnOf(t.id) : 0)}deg`, ...(t.kind === 'note' && { '--bounce': Math.round(6 + Math.abs(turnOf(t.id, 10))) }), ...(words && running(run || p.text, p.s)) }}>
      <div class="lies">${
        writes && !folder
          ? html`<${Write} text=${p.text} short lines focus onGrow=${longer} onPictures=${beside} onDone=${(text, more) => {
              setEdit('')
              setRun('')
              if (text !== undefined && text.trim() !== p.text) {
                if (text.trim()) change(t.id, { text })
                else takeAway([t.id])
              }
              if (more && text.trim()) begin(undefined, '', t.id, p.c)
            }} options=${r => colours(r, c => colour([t.id], c), p.c)} />`
          : html`<${Inner} t=${t} w=${b.w} high=${b.h} onName=${
              writes
                ? name => {
                    setEdit('')
                    if (name && name !== nameOf(p.text)) change(t.id, { text: called(p.text, name) })
                  }
                : undefined
            } />`
      }</div>
      ${p.m && SHAPES[p.m] && !t.big ? html`<${Sticker} is=${p.m} />` : null}${folder && !more.in ? html`<span class="pill opens">Open</span>` : null}${held && aim.says ? html`<span class="pill says">${aim.says}</span>` : null}
      ${
        !more.in && !writes
          ? html`${!t.fixed && html`<i class="grip" />`}<button class="more" aria-label="More" tabindex="-1" onClick=${e => {
              e.stopPropagation()
              bar?.id === t.id ? setBar() : barAt(t.id)
            }}><${Icon} is="dots" size=${16} /></button>`
          : null
      }
    </div>`
  }
  const Line = (l, more) =>
      html`<g key=${l.id} data-l=${l.id} data-a=${l.a} data-b=${l.b} class=${cls(l.thin && 'thin', l.quiet && 'quiet', bar?.id === l.id && 'on', more)}><path class="way ink" pathLength="1" />${l.own && html`<path class="way hit" data-id=${l.id} />`}</g>`,
    End = l =>
      html`<g key=${l.id} data-l=${l.id} data-a=${l.a} data-b=${l.b} class=${cls(l.thin && 'thin', bar && [l.id, l.a, l.b].includes(bar.id) && 'on')}><circle /><circle /></g>`
  const hung = [draft?.by && { id: 'draft', a: draft.by, b: 'draft' }, aim?.pull && { id: 'pull', a: '', b: '' }].filter(Boolean),
    picked = bar && G.papers.get(bar.id),
    group = picks.length > 1 && !aim && picks
  return html`<main ref=${desk} class=${cls('desk', under && 'beneath', fan && !fan.over && 'fanned-out', draft && 'drafting', (joins || aim?.pull) && 'joining')} onMouseDown=${e => {
    if (performance.now() - born.current < 400 || (e.target.closest('.writes') && !e.target.closest('.ProseMirror, input')))
      e.preventDefault()
  }} onPointerDown=${down} onPointerMove=${e => {
    points(e)
    drag(e)
  }} onPointerUp=${e => {
    const still = !hand.current?.moving
    up(e)
    if (still) tapped(e)
  }} onPointerCancel=${up} onClick=${click}
      onDblClick=${e => {
        if (!touch && !e.target.closest('.thing, .pill, .word, .hit, .away')) begin(spot(e.clientX, e.clientY))
      }} onContextMenu=${e => {
        e.preventDefault()
        if (touch) return
        const n = e.target.closest('.things > .thing'),
          l = e.target.closest('.hit, .word')
        if (n) {
          shut(true)
          barAt(n.dataset.id)
        } else if (l) barAt(l.dataset.id, point(e))
      }}
      onDragOver=${e => e.preventDefault()} onDrop=${e => {
        e.preventDefault()
        const g = givenIn(e.dataTransfer),
          p = spot(e.clientX, e.clientY)
        if (g.pictures.length) void pictures(g.pictures, p)
        else if (g.words) news(put(g.words, { ...p, sure: true }))
      }}>
    <i ref=${grid} class="grid" />
    <div ref=${stage} class="things">
      <svg class="lines" width="1" height="1" aria-hidden="true">${lines.map(l => Line(l))}${hung.map(l => Line(l, 'new'))}</svg>
      ${lines
        .filter(l => l.own && (l.text || edit === l.id))
        .map(
          l =>
            html`<div key=${'w' + l.id} class=${cls('word', edit === l.id && 'writes')} data-id=${l.id} role="button" aria-label=${l.text}>${
              edit === l.id
                ? html`<${Write} text=${l.text} short focus hint="Says" onDone=${text => {
                    setEdit('')
                    if (text !== undefined && text.trim() !== l.text) change(l.id, { text: text.trim() })
                  }} />`
                : nameOf(l.text)
            }</div>`,
        )}
      ${things.map(t => Thing(t, L[t.id]))}
      ${draft && html`<div key="draft" class=${cls('thing note draft writes', toneOf(draft), draft.c === LOOSE && runs(run).large && 'large')} style=${{ left: `${draft.x}px`, top: `${draft.y}px`, width: `${NOTE}px`, height: `${NOTE}px`, '--turn': '0deg', ...(draft.c === LOOSE && running(run)) }}><div class="lies"><${Write} key=${draft.n ?? 0} text=${typed.current} short lines focus hint=${draft.c === LOOSE ? HINT : ''} onGrow=${longer} onPictures=${beside} onDone=${wrote} options=${r => colours(r, c => setDraft(d => d && { ...d, c }), draft.c)} /></div></div>`}
      ${fan && html`<${Fan} key=${fan.id} fan=${fan} Thing=${Thing} n=${thing(fan.id)?.inside.length ?? 0} onGone=${() => setFan()} />`}
      <svg class="lines ends" width="1" height="1" aria-hidden="true">${[...lines, ...hung].map(End)}${things.filter(t => !lines.some(l => l.a === t.id || l.b === t.id)).map(t => html`<g key=${'p' + t.id} class=${cls('port', bar?.id === t.id && 'on')} data-p=${t.id}><circle /></g>`)}</svg>
      <i ref=${knob} class="knob" />
      ${aim?.lasso && html`<i class="lasso" style=${{ left: `${aim.lasso.x}px`, top: `${aim.lasso.y}px`, width: `${aim.lasso.w}px`, height: `${aim.lasso.h}px` }} />`}
    </div>
    ${
      !things.length && !draft && !under
        ? html`<div class="empty" style=${{ bottom: `${all - H}px` }}><button onClick=${() => begin(undefined, '', undefined, touch ? LOOSE : undefined)}>What are you thinking about?</button><p>${touch ? 'Press here and write.' : 'Just begin to type, anywhere.'} ${
            G.fresh
              ? html`It is kept under a <a href="#" onClick=${e => {
                  e.preventDefault()
                  ui.panel('key')
                }}>key</a> that only you have.`
              : ''
          }</p></div>`
        : null
    }
    <button class=${cls('away', away && !under && !draft && !edit && 'on')} aria-label="Show all" title="Show all" aria-hidden=${!away} tabindex=${away ? 0 : -1} onClick=${() => {
      touched.current = false
      glide(whole(true), 560, false)
    }}><${Icon} is="all" size=${19} /></button>
  </main>
  ${
    touch && !under && (draft || (edit && thing(edit)?.kind === 'note'))
      ? html`<${Over} name="This note">${[LOOSE, 0, 1, 2, 3, 4, 5].map(
          (c, n) =>
            html`<button key=${c} style=${{ '--n': n }} class=${`hop swatch c${c}`} aria-label=${TONES[c] ?? 'No paper'} aria-pressed=${((draft ? draft.c : G.papers.get(edit).c) ?? 0) === c} onClick=${() => (draft ? setDraft(d => d && { ...d, c }) : colour([edit], c))}><i /></button>`,
        )}<button style=${{ '--n': 7 }} class="hop" aria-label="Picture" onClick=${() => void choosePicture(true).then(l => l.length && (stage.current.querySelector('.writes') ? beside(l) : pictures(l)))}><${Icon} is="picture" size=${18} /></button><//>`
      : null
  }
  ${
    joins && !under
      ? html`<div class="pill hint">${touch ? 'Now touch the other one' : 'Now the other one'}<button onClick=${() => {
          setJoins('')
          setAim()
        }}>Cancel</button></div>`
      : null
  }
  ${
    group && !under
      ? html`<${Bar} key="many" ids=${group} at=${(() => {
          const b = hull(group.map(id => L[id]).filter(Boolean)),
            c = cam.current
          return { x: (b.x + b.w / 2) * c.k + c.x, y: b.y * c.k + c.y, low: (b.y + b.h) * c.k + c.y }
        })()} many=${group.length} onFolder=${() => together(group)} onEven=${() => lineUp(group)} onColour=${c => colour(group, c)} onRemove=${() => takeAway(group)} onDone=${() => {}} />`
      : bar && picked && !under
        ? html`<${Bar} key=${bar.id} at=${bar} p=${picked} t=${thing(bar.id)} desk=${at.desk} onDone=${() => setBar()} onEdit=${() => setEdit(bar.id)} onOpen=${() => {
            const t = thing(bar.id)
            if (t) open(t)
          }} onJoin=${() => setJoins(bar.id)} onColour=${c => colour([bar.id], c)} onStick=${m => stick(bar.id, m)} onRemove=${() => takeAway([bar.id])} onOut=${() => {
            settle()
            change(bar.id, { in: homeOf(G.papers.get(at.desk)) || null, x: null, y: null })
            ui.say('Taken out', undo)
          }} />`
        : null
  }`
}
/** What comes out of a folder while one points at it, and goes back in when one looks elsewhere. */
function Fan({ fan, Thing, n, onGone }) {
  const el = useRef(null),
    at = fan.box
  const hidden = i => ({
    transform: `translate(${at.x + at.w / 2 - fan.x - i.x - i.w / 2}px, ${at.y + at.h / 2 - fan.y - i.y - i.h / 2}px) scale(.62)`,
    opacity: 0.2,
  })
  useLayoutEffect(() => {
    ;[...el.current.children].forEach((e, m) => {
      const i = fan.items[m]
      if (i)
        e.animate([hidden(i), { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }], {
          duration: calm() ? 1 : 460,
          delay: calm() ? 0 : m * 18,
          easing: SPRING,
          fill: 'backwards',
        })
    })
  }, [])
  useLayoutEffect(() => {
    if (!fan.over) return
    const l = [...el.current.children]
      .map(
        (e, m) =>
          fan.items[m] &&
          e.animate(
            [
              { transform: 'none', opacity: 1 },
              { opacity: 0.9, offset: 0.55 },
              { ...hidden(fan.items[m]), opacity: 0 },
            ],
            { duration: calm() ? 1 : 230, easing: 'cubic-bezier(.5, 0, .4, 1)', fill: 'forwards' },
          ),
      )
      .filter(Boolean)
    void Promise.all(l.map(a => a.finished)).then(onGone, onGone)
  }, [fan.over])
  return html`<div ref=${el} class="fan" style=${{ left: `${fan.x * fan.z}px`, top: `${fan.y * fan.z}px`, width: `${fan.wide}px`, height: `${fan.tall}px`, transform: `scale(${fan.z})` }}>${fan.items.map(i => Thing(i.t, i, { in: true, turn: i.turn, key: 'fan' + i.t.id }))}${fan.items.filter(i => !i.t.part).length < n ? html`<span class="pill rest" style=${{ left: `${fan.dots}px`, top: `${fan.rest}px` }}>${n}</span>` : null}</div>`
}
/* ---- the small bar at something ---- */
function Bar({ at, p, t, many, desk, onDone, onEdit, onOpen, onJoin, onColour, onFolder, onEven, onStick, onRemove, onOut }) {
  const el = useRef(null),
    line = p?.a,
    [side, setSide] = useState(''),
    note = t?.kind === 'note',
    now = p ? (p.c ?? (toneOf(p) ? +toneOf(p)[1] : 0)) : undefined
  useLayoutEffect(() => {
    const e = el.current,
      w = e.offsetWidth,
      x = Math.max(10, Math.min(innerWidth - w - 10, at.x - w / 2)),
      y =
        at.y - e.offsetHeight - 12 > 60
          ? at.y - e.offsetHeight - 12
          : Math.max(60, Math.min(innerHeight - e.offsetHeight - 12, at.low + 12))
    e.style.left = `${x}px`
    e.style.top = `${y}px`
  })
  const S = (is, name, go) =>
      html`<button aria-label=${name} title=${name} onClick=${() => {
        onDone()
        go()
      }}><${Icon} is=${is} size=${18} /></button>`,
    More = (what, name, inner) =>
      html`<button aria-label=${name} title=${name} class=${what === 'colours' ? `swatch c${now ?? 0}` : ''} onClick=${() => setSide(what)}>${inner}</button>`
  return html`<div ref=${el} class="pill bar" role="toolbar" aria-label=${line ? 'This line' : many ? 'These' : 'This'}>
    ${
      side === 'colours'
        ? [0, 1, 2, 3, 4, 5, ...(note || many ? [LOOSE] : [])].map(
            c =>
              html`<button class=${`swatch c${c}`} aria-label=${c === LOOSE ? 'No paper' : TONES[c]} title=${c === LOOSE ? 'No paper' : TONES[c]} aria-pressed=${now === c} onClick=${() => {
                onDone()
                onColour(c)
                setSide('')
              }}><i /></button>`,
          )
        : side === 'stickers'
          ? STICKERS.map(
              m =>
                html`<button aria-label=${m} title=${m} aria-pressed=${p.m === m} onClick=${() => {
                  onDone()
                  onStick(m)
                }}><${Sticker} is=${m} /></button>`,
            )
          : line
            ? html`${S('pen', p.text ? 'Write' : 'Name', onEdit)}${S('bin', 'Take away', onRemove)}`
            : many
              ? html`<span class="n">${many}</span>${S('folder', 'Put together', onFolder)}${S('even', 'Line up', onEven)}${More('colours', 'Colour', html`<i />`)}${S('bin', 'Take away', onRemove)}`
              : html`${S(note ? 'pen' : 'opens', note ? 'Write' : 'Open', onOpen)}${t?.kind === 'folder' && !t.big ? S('words', 'Name', onEdit) : null}${S('join', 'Join', onJoin)}${t?.kind !== 'picture' && !t?.big ? More('colours', 'Colour', html`<i />`) : null}${t?.big ? null : More('stickers', 'Sticker', html`<${Icon} is="sticker" size=${18} />`)}
        ${desk && !t?.fixed ? S('out', 'Take it out', onOut) : null}${t?.fixed ? null : S('bin', 'Take away', onRemove)}`
    }
  </div>`
}

export { Desk, Fan, Bar }
