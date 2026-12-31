import { G, cls } from './state.js'
import { bare, nameOf, refsOf, unmarked } from '../words.js'
import { LOOSE, kindOf } from '../layout.js'
import { Picture, Text, picturesOf } from './reader.js'
import { html } from './lib.js'

/* ---- what lies on a board ---- */
/** What a board is about: the paper one has gone into, or on the board itself the one paper that has the largest heading. */
function leadOf(board, desk) {
  if (desk) return G.papers.get(desk)
  const l = G.inside(board).filter(p => /^\s*# /.test(bare(p.text)))
  return l.length === 1 ? l[0] : undefined
}
/** The folder in which something is seen. What lies in the paper a whole board is about lies on the board. */
const homeOf = p => (!p.in || leadOf(p.board)?.id === p.in ? '' : p.in)
const asThing = p => {
  const inside = G.inside(p.id),
    kind = kindOf(p, inside),
    pic = kind === 'picture' ? picturesOf(p.text)[0] : undefined
  return { id: p.id, p, kind, inside, pic, ratio: pic && pic.w / pic.h }
}
function thingsOn(board, desk) {
  const lead = leadOf(board, desk),
    l = [...G.inside(desk || board), ...(lead && !desk ? G.inside(lead.id) : [])].filter(k => k !== lead).map(asThing)
  if (lead) l.unshift({ ...asThing(lead), kind: 'paper', big: true, fixed: !!desk })
  return l
}
/** The lines between them. What lies deeper in a folder is joined with whatever its folder lies beside. A name in a text is a line as well, a thin one. */
function linesOn(things) {
  const here = new Map(things.map(t => [t.id, t])),
    seen = id => G.trail(id).findLast(p => here.has(p.id))?.id,
    out = new Map()
  const put = (a, b, l) => {
    if (a && b && a !== b && !out.has(`${a} ${b}`) && !out.has(`${b} ${a}`))
      out.set(`${a} ${b}`, { id: `${a}-${b}`, a, b, text: '', ...l })
  }
  for (const l of G.lines) if (here.has(l.a) && here.has(l.b)) put(l.a, l.b, { id: l.id, own: true, text: l.text })
  for (const l of G.lines) put(seen(l.a), seen(l.b))
  for (const t of things)
    for (const to of refsOf(t.p.text))
      if (here.has(to)) put(t.id, to, { thin: true, quiet: things[0].big && t !== things[0] && to !== things[0].id })
  return [...out.values()]
}
/** Words that stand on the board itself: how wide and how high they are. */
const loose = new Map()
function sizeOfWords(text) {
  const had = loose.get(text)
  if (had) return had
  const s = unmarked(bare(text).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')),
    big = s.length < 40,
    size = big ? 34 : 20,
    // As wide as a phone, so that they look the same everywhere.
    wide = 340,
    x = document.createElement('canvas').getContext('2d')
  x.font = `${big ? 700 : 500} ${size}px -apple-system, system-ui, sans-serif`
  x.letterSpacing = `${size * (big ? -0.03 : -0.012)}px`
  let w = 40,
    n = 0
  for (const line of s.split('\n')) {
    let run = 0
    n++
    for (const word of line.split(/\s+/)) {
      const m = x.measureText(word).width
      if (run && run + m > wide) {
        n++
        run = 0
      }
      w = Math.max(w, Math.min(wide, run + m))
      run += m + size * 0.25
    }
  }
  const is = { w: Math.ceil(w) + 24, h: Math.ceil(n * size * (big ? 1.12 : 1.34)) + 16, size }
  if (loose.size > 2000) loose.clear()
  loose.set(text, is)
  return is
}
const sizeOf = t => {
  const k = t.fixed ? 1 : (t.p.s ?? 1),
    b = t.big
      ? { w: 342, h: 456 }
      : t.kind === 'note'
        ? t.p.c === LOOSE
          ? sizeOfWords(t.p.text)
          : { w: 150, h: 150 }
        : t.kind === 'picture'
          ? { w: 236, h: Math.min(360, Math.max(110, 236 / (t.ratio || 1.4))) }
          : { w: 204, h: 272 }
  return { w: Math.round(b.w * k), h: Math.round(b.h * k) }
}
/** The first picture that can be found in a paper or in what lies in it. */
const firstPicture = (p, inside) => picturesOf(p.text)[0] ?? inside.map(k => picturesOf(k.text)[0]).find(Boolean)
/** A page, small. The less there is on it the larger are its words, as far as the longest of them has room. */
function Sheet({ p, w, high }) {
  const words = bare(p.text),
    few = !/^\s*(#|!\[)/.test(p.text) && words.length < 240,
    longest = Math.max(0, ...words.split(/\s+/).map(l => l.length)),
    z =
      few || picturesOf(p.text).length
        ? 1
        : ([
            [2.1, 90],
            [1.75, 170],
            [1.4, 330],
          ].find(([z, n]) => words.length < n && longest * 21 < 720 / z - 90 / z ** 0.4)?.[0] ?? 1),
    k = (w * z) / 720
  return html`<div class=${cls('sheet', few && 'few')}><div class="words" style=${{ transform: `scale(${k})`, height: `${Math.ceil(high / k)}px`, ...(z > 1 && { width: `${720 / z}px`, padding: `${Math.round(45 / z ** 0.4)}px` }) }}><${Text} of=${p.text} short /></div></div>`
}
/** A few words on a small square. The more there are the smaller they get. */
function Slip({ p }) {
  const words = bare(p.text),
    n = words.length + 26 * (words.split(/\n+/).length - 1),
    size =
      n < 12 && !/\S{9}/.test(words) ? 25 : n < 34 ? 18 : n < 80 ? 15.5 : n < 130 ? 13 : n < 180 ? 11.5 : n < 230 ? 10.4 : 9.4,
    l = p.c === LOOSE && sizeOfWords(p.text)
  return html`<div class=${cls('slip', l?.size > 30 && 'large')} style=${{ fontSize: `${(l ? (l.size / l.w) * 100 : size / 1.5).toFixed(3)}cqw`, ...(l && { padding: `0 ${((12 / l.w) * 100).toFixed(2)}cqw` }) }}><${Text} of=${p.text} /></div>`
}
const FLAP = (() => {
  const w = 240,
    hi = 320,
    r = 17,
    a = 74,
    b = 246,
    d = 26
  return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${a}C${w} ${a + 26} ${w - d} ${a + 24} ${w - d} ${a + 54}V${b - 54}C${w - d} ${b - 24} ${w} ${b - 26} ${w} ${b}V${hi - r}Q${w} ${hi} ${w - r} ${hi}H${r}Q0 ${hi} 0 ${hi - r}V${r}Q0 0 ${r} 0Z`
})()
function Folder({ p, inside, onName }) {
  const pic = firstPicture(p, inside),
    n = inside.length,
    name = nameOf(p.text)
  return html`<div class="folder-in"><i class="peek one" />${pic ? html`<${Picture} class="peek two" id=${pic.id} />` : html`<i class="peek two" />`}
    <svg viewBox="0 0 240 320" aria-hidden="true"><path d=${FLAP} /></svg><div class="label"><span>${n === 1 ? '1 thing' : `${n} things`}</span>
      ${
        onName
          ? html`<input value=${name} placeholder="Name" aria-label="Name of this folder" ref=${e => {
              if (e && !e.dataset.on) {
                e.dataset.on = '1'
                e.focus({ preventScroll: true })
                e.select()
              }
            }} onKeyDown=${e => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                e.currentTarget.blur()
              }
            }} onBlur=${e => onName(e.currentTarget.value.trim())} />`
          : html`<b>${name || 'Folder'}</b>`
      }</div></div>`
}
const Inner = ({ t, w, high, onName }) =>
  t.kind === 'folder' && !t.big
    ? html`<${Folder} p=${t.p} inside=${t.inside} onName=${onName} />`
    : t.kind === 'picture' && t.pic
      ? html`<${Picture} class="photo" id=${t.pic.id} data-pic=${t.pic.id} alt=${t.pic.alt} />`
      : t.kind === 'note'
        ? html`<${Slip} p=${t.p} />`
        : html`<${Sheet} p=${t.p} w=${w} high=${high} />`
const labelOf = t =>
  nameOf(t.p.text) || t.pic?.alt || (t.kind === 'picture' ? 'Picture' : t.kind === 'folder' ? 'Folder' : 'No name yet')
/** Its colour. What spoke for and against something once has kept the green and the red. */
const toneOf = p => (p.c ? 'c' + p.c : p.as === 'for' ? 'c1' : p.as === 'against' ? 'c2' : '')
/** The size of a note that is only just being written. */
const NOTE = 150

export {
  leadOf,
  homeOf,
  asThing,
  thingsOn,
  linesOn,
  LOOSE,
  loose,
  sizeOfWords,
  sizeOf,
  firstPicture,
  Sheet,
  Slip,
  FLAP,
  Folder,
  Inner,
  labelOf,
  toneOf,
  NOTE,
}
