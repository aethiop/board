import { stream } from '../flow.js'

/** The graph this page is about. */
let G
const setG = g => {
    G = g
  },
  peer = { here: false }
/** Something on the boards is different, and the page is being shut. */
const news = stream(),
  leaving = stream()
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
  mac = typeof navigator !== 'undefined' && /Mac|iP/.test(navigator.platform)
const CMD = mac ? '⌘' : 'Ctrl ',
  calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  cls = (...l) => l.filter(Boolean).join(' ')
/* ---- what one does, and how to take it back ---- */
const past = [],
  future = [],
  ui = {}
const some = (o, l) => Object.fromEntries(l.map(k => [k, o[k] ?? null]))
/** One step back: what was there before, by paper. */
function step(l) {
  const s = l
    .filter(([, b]) => b && Object.keys(b).length)
    .map(([id, b]) => ({ id, before: some(b, Object.keys(b)), after: some(G.papers.get(id), Object.keys(b)) }))
  if (s.length) {
    past.push(s)
    future.length = 0
  }
}
/** What was done on a board that is not there any more is passed over. */
const last = l => {
  while (l.length) {
    const s = l.pop()
    if (s.back || s.every(c => G.papers.has(c.id))) return s
  }
}
const undo = () => {
    const s = last(past)
    if (s?.back) void s.back()
    else if (s) {
      future.push(s)
      for (const c of [...s].reverse()) G.change(c.id, c.before)
    }
  },
  redo = () => {
    const s = last(future)
    if (s) {
      past.push(s)
      for (const c of s) G.change(c.id, c.after)
    }
  }
const change = (id, part) => step([[id, G.change(id, part)]])
/** Where there is no board yet, the first thing written makes one. */
function add(p) {
  if (!p.in && !G.boards.has(p.board)) void G.board({ id: p.board, name: 'My board' })
  const n = G.add(p)
  step([[n.id, { gone: true }]])
  return n
}
/** Takes a board away, or leaves it when it is somebody else's. */
async function drop(id) {
  const { name, share } = G.boards.get(id),
    here = ui.at().board === id,
    bring = await G.drop(id)
  const s = {
    back: async () => {
      if (past.includes(s)) past.splice(past.indexOf(s), 1)
      await bring()
      if (here) ui.go({ board: id, desk: '', open: '' })
    },
  }
  past.push(s)
  future.length = 0
  if (here) ui.go({ board: '', desk: '', open: '' }, true)
  ui.say(`${name} ${share && !share.own ? 'left' : 'deleted'}`, () => s.back().catch(wrong))
}
const wrong = e => ui.say(e.message ?? 'That did not work')
/** A picture as large as it is ever looked at, and no larger. */
async function shrunk(file) {
  const b = await createImageBitmap(file),
    k = Math.min(1, 1600 / Math.max(b.width, b.height)),
    w = Math.round(b.width * k),
    high = Math.round(b.height * k),
    c = Object.assign(document.createElement('canvas'), { width: w, height: high }),
    x = c.getContext('2d')
  x.drawImage(b, 0, 0, w, high)
  let s = c.toDataURL('image/webp', 0.86)
  if (!s.startsWith('data:image/webp')) {
    const a = x.getImageData(0, 0, w, high).data
    let clear = false
    for (let i = 3; i < a.length; i += 400)
      if (a[i] < 250) {
        clear = true
        break
      }
    s = clear ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86)
  }
  return G.keep(s, w, high)
}
const choosePicture = many =>
  new Promise(ok => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: many })
    i.onchange = () => ok([...i.files])
    i.oncancel = () => ok([])
    i.click()
  })
/** What was given in a paste or a drop: pictures, or words. */
const givenIn = t => ({
  pictures: [...(t?.files ?? [])].filter(f => f.type.startsWith('image/')),
  words: (t?.getData('text/plain') ?? '').trim(),
})
const copy = async (text, says) => {
  try {
    if (navigator.clipboard) await navigator.clipboard.writeText(text)
    else {
      const t = document.createElement('textarea')
      t.value = text
      t.style.cssText = 'position:fixed;opacity:0'
      document.body.append(t)
      t.select()
      document.execCommand('copy')
      t.remove()
    }
    ui.say(says)
  } catch {
    ui.say('This browser does not let me copy')
  }
}

export {
  drop,
  touch,
  mac,
  CMD,
  calm,
  cls,
  past,
  future,
  ui,
  some,
  step,
  undo,
  redo,
  change,
  add,
  wrong,
  shrunk,
  choosePicture,
  givenIn,
  copy,
  G,
  setG,
  peer,
  news,
  leaving,
}
