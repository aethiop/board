import { html, useLayoutEffect, useRef, useState } from './lib.js'
import { CMD, G, add, cls, touch, ui } from './state.js'
import { newId } from '../graph.js'
import { homeOf } from './things.js'
import { nameOf, tagsOf } from '../words.js'
import { kindOf } from '../layout.js'
import { Icon } from './signs.js'

/* ---- finding, and going from board to board ---- */
function Find({ at, words }) {
  const [q, setQ] = useState(words ?? ''),
    [on, setOn] = useState(0),
    [name, setName] = useState(),
    [empty, setEmpty] = useState(false),
    [fresh, setFresh] = useState(),
    box = useRef(null),
    w = q.trim(),
    board = G.boards.get(at.board)
  useLayoutEffect(() => {
    if (!touch || words) box.current.focus()
  }, [])
  const row = (sign, name, small, go, more) => ({ sign, name, small, go, more }),
    out = []
  const begin = name => {
    const id = newId()
    ui.panel('')
    void G.board({ id, name })
    ui.go({ board: id, desk: '', open: '' })
  }
  const place = p =>
    [p.board !== at.board && G.boards.get(p.board)?.name, homeOf(p) && nameOf(G.papers.get(p.in).text)].filter(Boolean).join(', ')
  if (w) {
    for (const p of G.find(w).slice(0, 12))
      out.push(
        row(kindOf(p, G.inside(p.id)) === 'note' ? 'note' : 'paper', nameOf(p.text) || 'Picture', place(p), () => ui.to(p.id)),
      )
    for (const b of [...G.boards.values()].filter(b => b.name.toLowerCase().includes(w.toLowerCase())))
      out.unshift(row('table', b.name, 'Board', () => ui.go({ board: b.id, desk: '', open: '' })))
    if (w[0] !== '#')
      out.push(
        row('plus', w, 'New paper', () => {
          const p = add({ text: '## ' + w, board: at.board, in: at.desk || undefined })
          ui.go({ open: p.id })
        }),
        row('plus', w, 'New board', () => begin(w)),
      )
  } else {
    for (const b of [...G.boards.values()]
      .filter(b => empty || b.id === at.board || !b.folder || G.on(b.id).length)
      .sort(
        (a, b) =>
          (b.id === at.board) - (a.id === at.board) || G.on(b.id).length - G.on(a.id).length || a.name.localeCompare(b.name),
      ))
      out.push(
        row(
          'table',
          b.name,
          G.on(b.id).length ? `${G.on(b.id).length}` : 'Empty',
          () => ui.go({ board: b.id, desk: '', open: '' }),
          b.id === at.board,
        ),
      )
  }
  const tags = w
    ? []
    : [
        ...G.on(at.board)
          .flatMap(p => tagsOf(p.text))
          .reduce((m, t) => m.set(t, (m.get(t) ?? 0) + 1), new Map()),
      ]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
  const Row = r => {
    const i = out.indexOf(r)
    return html`<button class=${cls('row', i === on && 'at')} aria-current=${r.more} ref=${e => {
      if (i === on) e?.scrollIntoView({ block: 'nearest' })
    }} onMouseMove=${() => setOn(i)} onClick=${() => {
      ui.panel('')
      r.go()
    }}><${Icon} is=${r.sign} size=${17} /><span>${r.name}</span><small>${r.small}</small></button>`
  }
  return html`<div class="veil" onClick=${() => ui.panel('')} /><div class="panel find" role="dialog" aria-label="Search">
    <input ref=${box} value=${q} placeholder="Find, or name something new" aria-label="Find" autocomplete="off" enterkeyhint="go" onInput=${e => {
      setQ(e.currentTarget.value)
      setOn(0)
    }}
      onKeyDown=${e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          setOn((on + (e.key === 'ArrowDown' ? 1 : -1) + out.length) % out.length)
        } else if (e.key === 'Enter' && out[on]) {
          e.preventDefault()
          ui.panel('')
          out[on].go()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          ui.panel('')
        }
      }} />
    <div class="rows">
      ${out.map(Row)}
      ${
        !w &&
        (fresh === undefined
          ? html`<button class="row" onClick=${() => setFresh('')}><${Icon} is="plus" size=${17} /><span>New board</span></button>`
          : html`<form class="fresh" onSubmit=${e => {
              e.preventDefault()
              if (fresh.trim()) begin(fresh.trim())
            }}><input value=${fresh} placeholder="What is it about?" aria-label="Name of the new board" autocomplete="off" enterkeyhint="go" ref=${e => {
              if (e && !e.dataset.on) {
                e.dataset.on = '1'
                e.focus()
              }
            }} onInput=${e => setFresh(e.currentTarget.value)} onKeyDown=${e => {
              if (e.key === 'Escape') {
                e.stopPropagation()
                setFresh()
              }
            }} /><button disabled=${!fresh.trim()}>Start</button></form>`)
      }
      ${!w && !empty && G.boards.size > out.length && html`<button class="quiet" onClick=${() => setEmpty(true)}>${G.boards.size - out.length} more, still empty</button>`}
      ${
        !w &&
        board &&
        (name === undefined
          ? html`<button class="quiet" onClick=${() => setName(board.name)}>Call this board something else</button>`
          : html`<form onSubmit=${e => {
              e.preventDefault()
              if (name.trim()) void G.board({ id: board.id, name: name.trim() })
              setName()
            }}><input value=${name} aria-label="Name of this board" ref=${e => {
              if (e && !e.dataset.on) {
                e.dataset.on = '1'
                e.focus()
                e.select()
              }
            }} onInput=${e => setName(e.currentTarget.value)} onBlur=${e => e.currentTarget.form.requestSubmit()} /></form>`)
      }
      ${!w && !touch && html`<button class="quiet" onClick=${() => ui.panel('keys')}>All keys<kbd>${CMD}/</kbd></button>`}
      ${
        tags.length > 0 &&
        html`<p class="tags">${tags.map(
          ([t]) =>
            html`<button onClick=${() => {
              setQ('#' + t)
              box.current.focus()
            }}>#${t}</button>`,
        )}</p>`
      }
    </div></div>`
}

export { Find }
