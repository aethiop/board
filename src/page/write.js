import { Editor, Extension } from '@tiptap/core'
import InlinePicture from '@tiptap/extension-image'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { TableKit } from '@tiptap/extension-table'
import { Placeholder } from '@tiptap/extensions'
import { Markdown } from '@tiptap/markdown'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import Kit from '@tiptap/starter-kit'
import Suggestion from '@tiptap/suggestion'
import { html, render, useLayoutEffect, useRef, useState } from './lib.js'
import { Icon, Row, choose, inline } from './signs.js'
import { clean, nameOf } from '../words.js'
import { G, calm, choosePicture, cls, givenIn, leaving, shrunk, touch, ui } from './state.js'
import { kindOf } from '../layout.js'
import { cellAt, header, inTable } from './table.js'
import { blank, show, viewPicture } from './reader.js'

/* ---- writing: it is Markdown when it is kept, and looks like what it will be while one writes ---- */
const pen = {},
  LEVEL = 3
/** Puts something at the cursor: under it, or over it where there is no room. */
function put(el, at, above) {
  if (!at) return
  const vv = visualViewport,
    w = el.offsetWidth,
    high = el.offsetHeight,
    roof = vv.offsetTop + 8,
    floor = vv.offsetTop + vv.height - 8,
    up = at.top - high - 10,
    under = at.bottom + 8
  const y = above ? (up > roof ? up : under) : under + high < floor ? under : Math.max(roof, up),
    x = above ? at.left + at.width / 2 - w / 2 : at.left - 14
  el.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, x)))}px, ${Math.round(y)}px)`
}
const atHand = put,
  pop = name => {
    const e = document.createElement('div')
    e.className = name
    document.body.append(e)
    return e
  }
/** A list that comes up at the cursor after a sign. */
function offering(key, char, items) {
  return Extension.create({
    name: key,
    addProseMirrorPlugins() {
      let el,
        l = [],
        on = 0,
        last
      const editor = this.editor
      const pick = o => {
        if (o && last) {
          const { range } = last
          editor.chain().focus().deleteRange(range).run()
          o.go()
        }
      }
      const draw = () => {
        if (!el) return
        el.hidden = !l.length
        render(
          char === '/'
            ? html`<${Row} items=${l} on=${on} pick=${pick} quiet />`
            : html`<div class="offers" role="listbox" onMouseDown=${e => e.preventDefault()}>${l.map(
                (o, i) =>
                  html`<button key=${o.name + i} role="option" aria-selected=${i === on} ref=${e => {
                    if (i === on) e?.scrollIntoView({ block: 'nearest' })
                  }} onClick=${() => pick(o)}><${Icon} is=${o.sign} size=${17} /><span>${o.name}</span>${o.small && html`<small>${o.small}</small>`}</button>`,
              )}</div>`,
          el,
        )
        const at = last?.clientRect?.()
        if (char === '/') {
          if (at && l.length) inline(el, at, 6)
        } else put(el, at)
      }
      return [
        Suggestion({
          editor,
          char,
          pluginKey: new PluginKey(key),
          allowSpaces: char !== '/',
          allowedPrefixes: char === '/' ? [' '] : null,
          allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
          items: ({ query }) => items(query, editor),
          render: () => ({
            onStart(p) {
              last = p
              l = p.items
              on = 0
              el = pop('pop')
              draw()
            },
            onUpdate(p) {
              last = p
              l = p.items
              on = Math.min(on, Math.max(0, l.length - 1))
              draw()
            },
            onKeyDown({ event: e }) {
              if (!l.length || !el) return false
              const [next, last] = char === '/' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowDown', 'ArrowUp']
              if (e.key === next || e.key === last) {
                on = (on + (e.key === next ? 1 : -1) + l.length) % l.length
                draw()
                return true
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                pick(l[on])
                return true
              }
              if (e.key === 'Escape') {
                l = []
                draw()
                e.stopPropagation()
                return true
              }
              return false
            },
            onExit() {
              if (el) {
                render(null, el)
                el.remove()
              }
              el = undefined
              last = undefined
            },
          }),
        }),
      ]
    },
  })
}
const TAG = /(?<![\p{L}\p{N}_&/#])#\p{L}[\p{L}\p{N}_-]*/gu
/** onText: at every change, for a page. onDone(text, more): it is over, for something short; more means one wants to write another one that hangs on it. */
function Write(props) {
  const el = useRef(null),
    now = useRef(props),
    known = useRef(props.text),
    ed = useRef()
  now.current = props
  useLayoutEffect(() => {
    const { page, short } = props
    let timer = 0,
      bubble,
      bars,
      asking = false,
      over = false
    const read = () => clean(editor.getMarkdown()),
      tell = () => {
        clearTimeout(timer)
        timer = 0
        const s = read()
        if (s === known.current) return
        known.current = s
        now.current.onText?.(s)
      }
    const done = more => {
      if (page) {
        tell()
        now.current.onDone?.()
        return
      }
      if (over) return
      over = true
      now.current.onDone(read(), more)
    }
    const insert = f => {
      if (f)
        void shrunk(f).then(
          t => {
            const src = /\((.*)\)/.exec(t)[1]
            editor
              .chain()
              .focus()
              .insertContent([
                { type: 'image', attrs: { src } },
                { type: 'text', text: ' ' },
              ])
              .run()
          },
          () => ui.say('That is no picture this browser can read'),
        )
    }
    const link = () => {
      if (editor.getAttributes('link').href) {
        editor.chain().focus().extendMarkRange('link').unsetLink().run()
        return
      }
      if (editor.state.selection.empty) {
        editor.chain().focus().insertContent('[[').run()
        return
      }
      asking = true
      draw()
    }
    const on = go => () => go(editor.chain().focus()).run()
    /** To a cell of the table one is in, or to the nearest there is. */
    const cell = (table, row, col) => editor.commands.setTextSelection(cellAt(editor.state.doc.nodeAt(table), table, row, col))
    /** Something is done to the rows or columns, and one stands in the new cell, or in the one that has moved up. The last one takes the table with it. */
    const cells = (what, down, right) => {
      const at = inTable(editor.state.selection)
      if (!at) return
      const { rows, cols } = at
      if ((what === 'deleteRow' && rows < 2) || (what === 'deleteColumn' && cols < 2)) {
        editor.chain().focus().deleteTable().run()
        return
      }
      editor.chain().focus()[what]().run()
      cell(at.pos, at.row + down, at.col + right)
      // In Markdown a table has a heading, always.
      if (!header(editor.state.doc.nodeAt(at.pos))) {
        cell(at.pos, 0, at.col)
        editor.commands.toggleHeaderRow()
      }
    }
    /** Enter goes to the cell below. In the last row it makes another one, and out of a row in which nothing stands it leads under the table. */
    const below = () => {
      const at = inTable(editor.state.selection)
      if (at.row < at.rows - 1) return cell(at.pos, at.row + 1, at.col)
      if (at.bare && at.rows > 2) {
        editor.chain().deleteRow().run()
        const end = at.pos + editor.state.doc.nodeAt(at.pos).nodeSize
        if (!editor.state.doc.nodeAt(end)?.isTextblock) editor.commands.insertContentAt(end, { type: 'paragraph' })
        return editor.commands.setTextSelection(end + 1)
      }
      cells('addRowAfter', 1, 0)
      return true
    }
    const DO = {
      head: on(c =>
        editor.isActive('heading', { level: LEVEL }) && !editor.state.selection.$head.parent.content.size
          ? c
          : c.toggleHeading({ level: LEVEL }),
      ),
      small: on(c => c.toggleHeading({ level: LEVEL + 1 })),
      bold: on(c => c.toggleBold()),
      italic: on(c => c.toggleItalic()),
      strike: on(c => c.toggleStrike()),
      list: on(c => c.toggleBulletList()),
      number: on(c => c.toggleOrderedList()),
      tick: on(c => c.toggleTaskList()),
      quote: on(c => c.toggleBlockquote()),
      code: on(c => c.toggleCodeBlock()),
      line: on(c => c.setHorizontalRule()),
      table: on(c => c.insertTable({ rows: 3, cols: 2, withHeaderRow: true })),
      rowadd: () => cells('addRowAfter', 1, 0),
      coladd: () => cells('addColumnAfter', 0, 1),
      rowdel: () => cells('deleteRow', 0, 0),
      coldel: () => cells('deleteColumn', 0, 0),
      bin: on(c => c.deleteTable()),
      link,
      picture: () => {
        pen.busy = true
        void choosePicture().then(l => {
          pen.busy = false
          if (l.length) insert(l[0])
          else editor.commands.focus()
        })
      },
    }
    const IS = {
      head: () => editor.isActive('heading', { level: LEVEL }),
      bold: () => editor.isActive('bold'),
      italic: () => editor.isActive('italic'),
      strike: () => editor.isActive('strike'),
      list: () => editor.isActive('bulletList'),
      tick: () => editor.isActive('taskList'),
      quote: () => editor.isActive('blockquote'),
      link: () => editor.isActive('link'),
    }
    const own = [
      ['Heading', 'head', 'title'],
      ['Small heading', 'small', ''],
      ['List', 'list', 'bullet'],
      ['Numbers', 'number', 'ordered list'],
      ['Tick box', 'tick', 'task todo'],
      ['Quote', 'quote', ''],
      ['Picture', 'picture', 'image photo'],
      ['Table', 'table', 'grid'],
      ['Line', 'line', 'divider rule'],
      ['Code', 'code', ''],
    ].map(([name, sign, also]) => ({ name, sign, also, go: DO[sign] }))
    /** All of it as a row of signs, in the line one writes in. In a note: its colours. */
    const options = () => {
      if (!page) {
        now.current.options?.(el.current.closest('.thing')?.getBoundingClientRect())
        return
      }
      const { empty, $head: f } = editor.state.selection
      if (!empty || !f.parent.isTextblock || f.parent.type.spec.code) return
      const bare = !f.parent.content.size,
        at = editor.view.coordsAtPos(f.end()),
        box = el.current
      box.classList.add('chooses')
      choose(own, e => inline(e, at, bare ? 8 : 16), { quiet: true, onShut: () => box.classList.remove('chooses') })
    }
    const lead = p =>
      editor
        .chain()
        .focus()
        .insertContent([
          { type: 'text', text: nameOf(p.text) || 'Paper', marks: [{ type: 'link', attrs: { href: '#' + p.id } }] },
          { type: 'text', text: ' ' },
        ])
        .run()
    // First what lies on this board, then something new, then what lies on the others, each with the name of its board.
    const papers = words => {
      const w = words.replace(/\]+$/, '').trim(),
        { make, id } = now.current,
        on = G.papers.get(id)?.board ?? ui.at().board,
        l = (w ? G.find(w) : [...G.papers.values()].filter(p => G.alive(p)).sort((a, b) => b.changed - a.changed)).filter(
          p => p.id !== id && nameOf(p.text),
        )
      const own = l.filter(p => p.board === on),
        of = p => ({
          name: nameOf(p.text),
          sign: kindOf(p) === 'note' ? 'note' : 'paper',
          small: p.board !== on && G.boards.get(p.board)?.name,
          go: () => lead(p),
        })
      return [
        ...own.slice(0, 7).map(of),
        ...(w && make && !own.some(p => nameOf(p.text).toLowerCase() === w.toLowerCase())
          ? [{ name: `New: ${w}`, sign: 'plus', go: () => lead(make(w)) }]
          : []),
        ...l
          .filter(p => p.board !== on)
          .slice(0, own.length > 3 ? 2 : 4)
          .map(of),
      ]
    }
    /** How far something has to move so that it lies between two others. What is too long for that shows its beginning. */
    const into = (a, b, from, to) => (a < from || b - a > to - from ? a - from : b > to ? b - to : 0)
    /** What one writes stays in view, over the keyboard of a phone. On a board all of it, as far as there is room. */
    const reveal = () => {
      const box = el.current?.closest('.scroll, .desk'),
        vv = visualViewport
      if (!box || !editor.isFocused) return
      const c = editor.view.coordsAtPos(editor.state.selection.head),
        floor = vv.offsetTop + vv.height - (touch ? 84 : 96),
        roof = vv.offsetTop + 96
      const by = c.bottom > floor ? c.bottom - floor : c.top < roof ? c.top - roof : 0
      if (box.matches('.desk')) {
        const r = el.current.parentElement.getBoundingClientRect(),
          low = vv.offsetTop + vv.height - (touch ? 70 : 24)
        ui.nudge(
          into(r.left, r.right, vv.offsetLeft + 12, vv.offsetLeft + vv.width - 12),
          r.height > low - roof + 20 ? by : into(r.top, r.bottom, roof - 20, low),
        )
      } else {
        box.scrollTop += by
        const at = inTable(editor.state.selection) && editor.view.domAtPos(editor.state.selection.head).node,
          own = (at?.nodeType === 1 ? at : at?.parentElement)?.closest('td, th')
        if (own) {
          const w = own.closest('.tableWrapper'),
            o = own.getBoundingClientRect(),
            r = w.getBoundingClientRect()
          w.scrollLeft += into(o.left, o.right, r.left, r.right)
        }
      }
    }
    const editor = (ed.current = new Editor({
      element: el.current,
      content: props.text,
      contentType: 'markdown',
      autofocus: false,
      injectCSS: false,
      extensions: [
        // A picture that stands alone in a line still stands in a paragraph.
        Kit.extend({
          addExtensions() {
            return this.parent().map(e =>
              e.name === 'paragraph'
                ? e.extend({ parseMarkdown: (t, m) => m.createNode('paragraph', undefined, m.parseInline(t.tokens ?? [])) })
                : e,
            )
          },
        }).configure({
          underline: false,
          heading: { levels: [1, 2, 3, 4] },
          link: {
            openOnClick: false,
            autolink: true,
            linkOnPaste: true,
            HTMLAttributes: { target: null, rel: null, class: null },
          },
          dropcursor: { width: 1.5, class: 'dropping' },
        }),
        InlinePicture.extend({
          addNodeView:
            () =>
            ({ node }) => {
              const dom = document.createElement('img'),
                m = /^pic:([a-z0-9]+)\.(\d+)x(\d+)$/.exec(node.attrs.src ?? '')
              dom.alt = node.attrs.alt ?? ''
              dom.draggable = false
              if (m) {
                dom.width = m[2]
                dom.height = m[3]
                dom.dataset.pic = m[1]
                show(dom, m[1])
                if (page && !node.marks.some(mark => mark.type.name === 'link')) {
                  dom.tabIndex = 0
                  dom.setAttribute('role', 'button')
                  dom.setAttribute('aria-haspopup', 'dialog')
                  dom.setAttribute('aria-label', dom.alt ? 'Open picture, ' + dom.alt : 'Open picture')
                  // Leave Shift with the editor for selecting the picture along with the surrounding text.
                  dom.onmousedown = e => {
                    if (e.button === 0 && !e.shiftKey) e.preventDefault()
                  }
                  dom.onclick = e => {
                    if (!e.shiftKey) viewPicture(dom)
                  }
                  dom.onkeydown = e => {
                    if (e.key === 'Tab') e.stopPropagation()
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      e.stopPropagation()
                      viewPicture(dom)
                    }
                  }
                }
              }
              return { dom }
            },
        }).configure({ inline: true }),
        TaskList,
        TaskItem.configure({ nested: true }),
        TableKit.configure({ table: { resizable: false } }),
        Markdown.configure({ markedOptions: { breaks: true } }),
        Extension.create({
          name: 'tags',
          addProseMirrorPlugins: () => [
            new Plugin({
              props: {
                decorations(s) {
                  const l = []
                  s.doc.descendants((n, at, over) => {
                    if (n.isText && !over?.type.spec.code && !n.marks.some(m => m.type.name === 'link' || m.type.name === 'code'))
                      for (const m of n.text.matchAll(TAG))
                        l.push(Decoration.inline(at + m.index, at + m.index + m[0].length, { class: 'tag' }))
                  })
                  return DecorationSet.create(s.doc, l)
                },
              },
            }),
          ],
        }),
        Placeholder.configure({
          placeholder: ({ editor: e, pos }) =>
            !pos && blank(e.getText()) && e.state.doc.childCount < 2
              ? page
                ? 'Write what you’re thinking.'
                : (props.hint ?? '')
              : '',
          showOnlyCurrent: false,
        }),
        ...(short
          ? []
          : [
              offering('list', '/', words => {
                const w = words.toLowerCase()
                return own.filter(o => !w || o.name.toLowerCase().includes(w) || o.also.includes(w))
              }),
            ]),
        offering('papers', '[[', papers),
        Extension.create({
          name: 'keys',
          priority: 200,
          addKeyboardShortcuts: () => ({
            Escape: () => {
              if (asking) {
                asking = false
                draw()
              } else if (page) editor.commands.blur()
              else done()
              return true
            },
            'Mod-Enter': () => {
              if (page) editor.commands.blur()
              else done()
              return true
            },
            // In what is short Enter is the end of it. With Shift it begins a new line, and Tab goes on with another one.
            // On a phone nobody has Shift at hand, and there is a button that says Done.
            ...(short && {
              Enter: () => {
                if (props.lines && touch) return false
                done()
                return true
              },
            }),
            ...(page && { Enter: () => !!inTable(editor.state.selection) && below() }),
            Tab: () => {
              for (const k of ['listItem', 'taskItem']) if (editor.can().sinkListItem(k)) return editor.commands.sinkListItem(k)
              const at = inTable(editor.state.selection)
              if (at) {
                if (!editor.commands.goToNextCell()) {
                  cells('addRowAfter', 1, 0)
                  cell(at.pos, at.row + 1, 0)
                }
                return true
              }
              if (page && editor.view.dom.querySelector('img[aria-haspopup]')) return false
              if (!page) done(true)
              return true
            },
            'Shift-Tab': () => {
              for (const k of ['listItem', 'taskItem']) if (editor.can().liftListItem(k)) return editor.commands.liftListItem(k)
              if (inTable(editor.state.selection)) editor.commands.goToPreviousCell()
              return true
            },
            Space: () => {
              const { empty, $from: f } = editor.state.selection
              if (
                !page ||
                !empty ||
                !['paragraph', 'heading'].includes(f.parent.type.name) ||
                f.parent.content.size ||
                f.depth > 1
              )
                return false
              options()
              return true
            },
          }),
        }),
      ],
      editorProps: {
        attributes: {
          'aria-label': props.label ?? 'Paper',
          autocapitalize: 'sentences',
          autocorrect: 'on',
          spellcheck: 'true',
          class: 'text',
        },
        handleScrollToSelection: () => {
          reveal()
          return true
        },
        handlePaste: (v, e) => {
          const g = givenIn(e.clipboardData)
          if (g.pictures.length) {
            if (now.current.onPictures) now.current.onPictures(g.pictures)
            else g.pictures.forEach(insert)
            return true
          }
          if (!e.clipboardData.getData('text/html') && /^(#{1,6} |[-*] |\d+\. |> )|\*\*|\]\(/m.test(g.words)) {
            editor.commands.insertContent(g.words, { contentType: 'markdown' })
            return true
          }
          return false
        },
        handleDrop: (v, e, _, moved) => {
          const g = givenIn(e.dataTransfer)
          if (moved || !g.pictures.length) return false
          e.preventDefault()
          e.stopPropagation()
          const at = v.posAtCoords({ left: e.clientX, top: e.clientY })
          if (at) editor.commands.setTextSelection(at.pos)
          g.pictures.forEach(insert)
          return true
        },
        handleClick: (v, _, e) => {
          const a = e.target.closest('a'),
            tag = e.target.closest('.tag'),
            to = a?.getAttribute('href') ?? ''
          if (!v.state.selection.empty) return false
          if (to[0] === '#') {
            tell()
            ui.to(to.slice(1), true)
            return true
          }
          if (/^https?:/.test(to)) {
            open(to, '_blank', 'noopener,noreferrer')
            return true
          }
          if (tag && page) {
            ui.panel('find', tag.textContent)
            return true
          }
          return false
        },
      },
      onUpdate: () => {
        if (page) {
          clearTimeout(timer)
          timer = setTimeout(tell, 350)
        } else now.current.onGrow?.(read())
      },
      onFocus: () => {
        pen.does = w => DO[w]()
        pen.options = options
        now.current.onFocus?.()
      },
      // On a phone the keyboard is put away with a tick, and then it is done.
      onBlur: ({ event }) => {
        if (event.relatedTarget?.closest?.('.bubble, .pop')) return
        asking = false
        draw(true)
        grid(true)
        setTimeout(() => {
          if (!editor.isDestroyed && !editor.isFocused && !pen.busy) done()
        }, 60)
      },
      onSelectionUpdate: () => draw(),
      onTransaction: () => {
        if (bubble) draw()
        grid()
      },
    }))
    // At once and not a moment later: a phone brings its keyboard only for the finger that has just touched, and whoever types fast has typed on already.
    if (props.focus) {
      editor.commands.setTextSelection(editor.state.doc.content.size)
      editor.view.dom.focus({ preventScroll: true })
      editor.view.focus()
    }
    /** Over what is chosen: the marks, and a way to make a paper out of it. On a phone the bar at the keyboard has them. */
    function draw(off) {
      const s = editor.state.selection,
        up = !off && !touch && !s.empty && !('node' in s) && (editor.isFocused || asking) && !editor.isActive('codeBlock')
      if (!up) {
        if (bubble) {
          render(null, bubble)
          bubble.remove()
          bubble = undefined
        }
        asking = false
        return
      }
      bubble ??= pop('bubble')
      const B = (is, name) =>
        html`<button aria-label=${name} title=${name} aria-pressed=${IS[is]?.()} onClick=${DO[is]}><${Icon} is=${is} size=${17} /></button>`
      render(
        asking
          ? html`<input class="pill" ref=${e => {
              if (e && !e.dataset.on) {
                e.dataset.on = '1'
                e.focus()
              }
            }} placeholder="https://" aria-label="Where it leads" onKeyDown=${e => {
              if (e.key === 'Enter') {
                const v = e.currentTarget.value.trim()
                asking = false
                if (v)
                  editor
                    .chain()
                    .focus()
                    .setLink({ href: /^[a-z]+:|^#/i.test(v) ? v : 'https://' + v })
                    .run()
                else editor.commands.focus()
                draw()
              } else if (e.key === 'Escape') {
                asking = false
                editor.commands.focus()
                draw()
              }
            }} />`
          : html`<div class="pill bar" onMouseDown=${e => e.preventDefault()}>${B('bold', 'Bold')}${B('italic', 'Italic')}${B('strike', 'Strike through')}${B('link', 'Link')}${B('head', 'Heading')}${B('quote', 'Quote')}</div>`,
        bubble,
      )
      const a = editor.view.coordsAtPos(s.from),
        b = editor.view.coordsAtPos(s.to),
        one = Math.abs(a.top - b.top) < 4,
        r = el.current.getBoundingClientRect()
      put(bubble, new DOMRect(one ? a.left : r.left, a.top, one ? b.right - a.left : r.width, b.bottom - a.top), true)
    }
    /** In a table: what can be done to it. On a phone the bar at the keyboard shows that instead. */
    function grid(off) {
      const s = editor.state.selection,
        up = !off && page && editor.isFocused && inTable(s)
      pen.table?.(!!up)
      if (!up || touch || !s.empty) {
        const e = bars
        bars = undefined
        if (!e) return
        e.style.pointerEvents = 'none'
        e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm() ? 1 : 120, fill: 'forwards' }).finished.then(() => {
          render(null, e)
          e.remove()
        })
        return
      }
      if (!bars) {
        bars = pop('bubble')
        render(
          html`<div class="pill bar" role="toolbar" aria-label="Table" onMouseDown=${e => e.preventDefault()}>${TABLE.map(([is, name]) => html`<button key=${is} aria-label=${name} title=${name} onClick=${DO[is]}><${Icon} is=${is} size=${17} /></button>`)}</div>`,
          bars,
        )
      }
      const r = editor.view.nodeDOM(up.pos).getBoundingClientRect(),
        e = bars.offsetWidth,
        y = Math.max(visualViewport.offsetTop + 66, r.top - bars.offsetHeight - 8)
      bars.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - 8, r.right) - e))}px, ${Math.round(y)}px)`
    }
    const moved = () => {
        if (bubble) draw()
        if (bars) grid()
      },
      stay = leaving.on(() => {
        if (page) tell()
        else done()
      })
    addEventListener('scroll', moved, true)
    addEventListener('resize', moved)
    visualViewport.addEventListener('resize', reveal)
    if (short && props.focus) requestAnimationFrame(() => !editor.isDestroyed && reveal())
    return () => {
      removeEventListener('scroll', moved, true)
      stay()
      visualViewport.removeEventListener('resize', reveal)
      removeEventListener('resize', moved)
      draw(true)
      grid(true)
      if (page) {
        if (timer) tell()
        now.current.onDone?.()
      } else done()
      pen.busy = false
      editor.destroy()
    }
  }, [])
  // Somebody else has written here in the meantime.
  useLayoutEffect(() => {
    const e = ed.current
    if (props.page && e && !e.isFocused && props.text !== known.current) {
      known.current = props.text
      e.commands.setContent(props.text, { contentType: 'markdown', emitUpdate: false })
    }
  }, [props.text])
  return html`<div class=${cls('write', props.page && 'long')} ref=${el} />`
}
const TABLE = [
    ['rowadd', 'Row below'],
    ['coladd', 'Column to the right'],
    ['rowdel', 'Remove this row'],
    ['coldel', 'Remove this column'],
    ['bin', 'Remove the table'],
  ],
  MARKS = [
    ['head', 'Heading'],
    ['bold', 'Bold'],
    ['list', 'List'],
    ['tick', 'Tick box'],
    ['quote', 'Quote'],
    ['link', 'Link'],
    ['picture', 'Picture'],
  ]
/** A bar over the keyboard of a phone. A finger on it does not end the writing, but on Done. */
const Over = ({ name, children }) =>
  html`<div class="pill bar marks" role="toolbar" aria-label=${name} onMouseDown=${e => e.preventDefault()} onTouchStart=${e => {
    if (!e.target.closest('.done')) e.stopPropagation()
  }}>${children}<button class="done" onClick=${() => document.activeElement?.blur()}>Done</button></div>`
/** On a phone the marks stand over the keyboard, and in a table what can be done to that. */
function Marks() {
  const [table, setTable] = useState(false)
  useLayoutEffect(() => {
    pen.table = setTable
    return () => {
      pen.table = undefined
    }
  }, [])
  return html`<${Over} name=${table ? 'Table' : 'Marks'}>${(table ? TABLE : MARKS).map(
    ([w, name], n) =>
      html`<button key=${w} style=${{ '--n': n }} class="hop" aria-label=${name} onClick=${() => pen.does?.(w)}><${Icon} is=${w} size=${19} /></button>`,
  )}<//>`
}

export { pen, LEVEL, put, atHand, pop, offering, TAG, Write, Marks, Over }
