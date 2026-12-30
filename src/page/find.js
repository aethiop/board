import { html, useLayoutEffect, useRef, useState } from './lib.js'
import { CMD, G, add, calm, cls, drop, touch, ui, wrong } from './state.js'
import { newId } from '../graph.js'
import { homeOf } from './things.js'
import { nameOf, tagsOf } from '../words.js'
import { kindOf } from '../layout.js'
import { Icon, Sure } from './signs.js'

/** A board while one changes it: its name, and taking it away. */
function Change({ board, onDone }) {
  const [name, setName] = useState(board.name),
    [busy, setBusy] = useState(false),
    box = useRef(null),
    over = useRef(false),
    { share } = board,
    guest = share && !share.own
  useLayoutEffect(() => {
    box.current.focus()
    box.current.select()
  }, [])
  const done = keep => {
    if (over.current) return
    over.current = true
    // Whoever gives a name means it, whatever the project is called.
    if (keep && name.trim() && name.trim() !== board.name)
      void G.board({ id: board.id, name: name.trim().slice(0, 80), named: true }).catch(wrong)
    onDone()
  }
  const away = async () => {
    over.current = true
    setBusy(true)
    await box.current.form
      .animate([{}, { opacity: 0, transform: 'translateX(10px) scale(.98)' }], { duration: calm() ? 1 : 200, fill: 'forwards' })
      .finished.catch(() => {})
    try {
      await drop(board.id)
    } catch (e) {
      wrong(e)
    }
    onDone()
  }
  // A press on the button must not end the writing first.
  const hold = { onMouseDown: e => e.preventDefault(), type: 'button', class: 'back', disabled: busy }
  return html`<form class="change" onSubmit=${e => {
    e.preventDefault()
    done(true)
  }}><input ref=${box} value=${name} aria-label="Name of the board" maxlength="80" autocomplete="off" enterkeyhint="done" onInput=${e => setName(e.currentTarget.value)} onBlur=${() => done(true)} onKeyDown=${e => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      done()
    }
  }} />${
    share
      ? html`<${Sure} ...${hold} name=${guest ? 'Leave' : 'Delete'} really=${guest ? 'Really leave?' : 'For everybody?'} go=${away} />`
      : html`<button ...${hold} onClick=${away}>Delete</button>`
  }</form>`
}

/* ---- finding, and going from board to board ---- */
function Find({ at, words }) {
  const [q, setQ] = useState(words ?? ''),
    [on, setOn] = useState(0),
    [edit, setEdit] = useState(),
    [empty, setEmpty] = useState(false),
    [fresh, setFresh] = useState(),
    box = useRef(null),
    w = q.trim()
  useLayoutEffect(() => {
    if (!touch || words) box.current.focus()
  }, [])
  const row = (sign, name, small, go, more, board) => ({ sign, name, small, go, more, board }),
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
      out.unshift(row('table', b.name, 'Board', () => ui.go({ board: b.id, desk: '', open: '' }), undefined, b))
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
          b,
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
    if (r.board && edit === r.board.id)
      return html`<${Change} key=${'change ' + edit} board=${r.board} onDone=${() => {
        setEdit()
        if (!touch) setTimeout(() => box.current?.focus())
      }} />`
    const line = html`<button class=${cls('row', i === on && 'at')} aria-current=${r.more} ref=${e => {
      if (i === on) e?.scrollIntoView({ block: 'nearest' })
    }} onMouseMove=${() => setOn(i)} onClick=${() => {
      ui.panel('')
      r.go()
    }}><${Icon} is=${r.sign} size=${17} /><span>${r.name}</span><small>${r.small}</small></button>`
    return r.board
      ? html`<div class=${cls('board', i === on && 'at')} key=${r.board.id} onMouseMove=${() => setOn(i)}>${line}<button class="more" aria-label=${`Rename or delete ${r.name}`} title="Rename or delete" onClick=${() => setEdit(r.board.id)}><${Icon} is="dots" size=${18} /></button></div>`
      : line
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
