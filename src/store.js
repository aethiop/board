// GUN and SEA on top of something that keeps atoms: one key of one node, with the moment it was written.
//
// What keeps them is SQLite on a computer and at the relay, and IndexedDB in a browser. It has
//   put(soul, key, value, state)      read(soul, key or LEX)      mine(pub)      all that is under one public key

/** Later than every letter there is. */
const END = '\u{10ffff}'
/** The stretch of keys a LEX asks for: '*' is how they begin, '>' and '<' from where to where. */
const range = lex => {
  const a = lex?.['*'] ?? '',
    b = lex?.['>'] ?? '',
    c = lex?.['*'] === undefined ? END : a + END,
    d = lex?.['<'] ?? END
  return [a > b ? a : b, c < d ? c : d]
}
/** GUN greets everybody on the console, and an MCP server speaks on that very line. */
const quietly = go => {
  const log = console.log
  console.log = () => {}
  try {
    return go()
  } finally {
    console.log = log
  }
}
/** SEA looks for GUN under this name. */
const BETWEEN = '\n;var GUN = window.GUN;\n'
/** The relay may not turn words into a program, so it brings the program itself. */
const program = code =>
  typeof code === 'function'
    ? code
    : new Function('window', 'self', 'location', 'module', 'require', code + '\n;return window.GUN')

/** What each GUN does with what it hears, by its options. serves: others ask this one. line: others write here as well. */
const hears = Gun =>
  function (root) {
    this.to.next(root)
    if (root.once) return
    // A shared board comes over a line of its own, and there every signature is checked.
    if (root.opt.line) {
      root.opt.mesh = Gun.Mesh(root)
      return
    }
    // What a page hears comes from the peer that sent it the page itself, and that one has checked every signature. To check them again costs a phone seconds.
    if (!root.opt.serves) {
      root.on('in', function (m) {
        if (m._?.via) m._.faith = true
        this.to.next(m)
      })
      return
    }
    // Whoever serves has everything. What is written goes on to all the others, but nobody else is asked, nor told what somebody asks for:
    // GUN takes answers that come from several sides at once for the same one, and now and then drops them all.
    const mesh = (root.opt.mesh = Gun.Mesh(root))
    mesh.way = m => {
      if (!m.get) mesh.say(m, root.opt.peers)
    }
  }
const keeps = atoms =>
  function (root) {
    this.to.next(root)
    root.on('put', async function (m) {
      this.to.next(m)
      const p = m.put
      if (p?.['#'] === undefined || p['.'] === undefined) return
      await atoms.put(p['#'], p['.'], p[':'], p['>'])
      if (m['#']) root.on('in', { '@': m['#'], ok: 1 })
    })
    root.on('get', async function (m) {
      this.to.next(m)
      const soul = m.get?.['#']
      if (typeof soul !== 'string') return
      let node
      for (const r of await atoms.read(soul, m.get['.'])) {
        node ??= { _: { '#': soul, '>': {} } }
        node[r.key] = r.val
        node._['>'][r.key] = r.state
      }
      // It was looked at when it was written: nobody has to do that again.
      const known = () => {}
      known.faith = true
      if (node || root.opt.serves) root.on('in', { '@': m['#'], put: node && { [soul]: node }, _: known })
    })
  }
/** Given the code of both. more: another GUN beside it on the same store, for a shared board. */
function gunOn(code, window, atoms, opt) {
  // SEA sends every page that came over http to https. Here it gets an address it is content with, and crypto of its own where the browser gives none.
  const Gun = quietly(() => program(code)(window, window, { protocol: 'https:', host: '', hostname: '', origin: '' }))
  Gun.on('opt', hears(Gun))
  Gun.on('create', keeps(atoms))
  // secure: nothing is taken that is not signed. faith: what comes out of the own drawer was signed already.
  const make = opt =>
    quietly(() =>
      Gun({ localStorage: false, radisk: false, multicast: false, axe: false, secure: true, faith: true, peers: [], ...opt }),
    )
  return { gun: make(opt), SEA: window.SEA, Gun, atoms, more: () => make({ WebSocket: false, line: true }) }
}

export { END, BETWEEN, range, gunOn }
