// Streams, as small as they can be. The whole program is made of them: what happens goes in at one end, and everything one sees follows from it.
//
//   A stream is what happens, one thing after the other. Call it to say something, `.on` to hear it. `.on` gives back a way to stop.
//   A cell is a stream that remembers. Call it with nothing to ask what is so now.

const stream = () => {
  const ears = new Set()
  const say = what => {
    for (const ear of [...ears]) ear(what)
  }
  say.on = ear => {
    ears.add(ear)
    return () => ears.delete(ear)
  }
  return say
}
/** A stream that hears another one for as long as there is anybody to hear it itself. */
const through = tie => {
  let count = 0,
    untie
  const out = stream()
  return {
    on(ear) {
      const off = out.on(ear)
      if (!count++) untie = tie(out)
      return () => {
        off()
        if (!--count) untie()
      }
    },
  }
}
const map = (f, s) => through(out => s.on(v => out(f(v))))
const filter = (is, s) =>
  through(out =>
    s.on(v => {
      if (is(v)) out(v)
    }),
  )
const merge = (...l) =>
  through(out => {
    const off = l.map(s => s.on(out))
    return () => off.forEach(f => f())
  })
/** What everything that has happened so far comes to. */
const scan = (f, first, s) => {
  let now = first
  const out = stream(),
    cell = () => now
  s.on(v => {
    const next = f(now, v)
    if (next !== now) {
      now = next
      out(now)
    }
  })
  cell.on = out.on
  return cell
}
/** Something that follows from a cell. It is worked out when somebody asks, and only once for each time the cell has changed. */
const derive = (f, cell) => {
  let from, is
  return () => {
    const now = cell()
    if (now !== from) {
      from = now
      is = f(now)
    }
    return is
  }
}
/** What comes within a moment goes on together. */
const gather = (ms, s) =>
  through(out => {
    let l = [],
      soon
    const off = s.on(v => {
      l.push(v)
      soon ??= setTimeout(() => {
        const all = l
        l = []
        soon = undefined
        out(all)
      }, ms)
    })
    return () => {
      off()
      clearTimeout(soon)
    }
  })
/** What the browser tells, as a stream. */
const told = (from, name, how) =>
  through(out => {
    from.addEventListener(name, out, how)
    return () => from.removeEventListener(name, out, how)
  })
/** Waits until something is so, and looks again whenever the stream says something. Gives back false when it takes too long. */
const until = (is, s, ms) =>
  new Promise(ok => {
    if (is()) {
      ok(true)
      return
    }
    const end = so => {
        off()
        clearTimeout(late)
        ok(so)
      },
      off = s.on(() => {
        if (is()) end(true)
      }),
      late = setTimeout(() => end(is()), ms)
  })

export { stream, map, filter, merge, scan, derive, gather, told, until }
