// Puts together what a web server needs, in dist: node tools/site.mjs [a folder whose files come along]
// There is nothing to compile. It only fills in the service worker, and says in vercel.json what the page may do.
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { libraries } from '../server/libraries.js'
import { ROOT } from '../server/serve.js'
import { outside } from '../src/libs.js'
import { at as RELAY } from '../src/relay.js'

const out = join(ROOT, 'dist'),
  own = !!process.env.RELAY,
  read = f => readFileSync(join(ROOT, f), 'utf8')
const page = [
  'index.html',
  'style.css',
  ...['src', 'src/page'].flatMap(d =>
    readdirSync(join(ROOT, d))
      .filter(f => f.endsWith('.js'))
      .map(f => `${d}/${f}`),
  ),
]
const texts = Object.fromEntries(
  page.map(f => [f, f === 'index.html' && own ? read(f).replace('<html', `<html data-relay="${RELAY}"`) : read(f)]),
)
const lib = libraries(process.env.DATA ?? join(homedir(), '.board'), [texts['index.html'], texts['style.css']])
await lib.every()
const fill = (s, name, is) => s.replace(new RegExp(`^const ${name} = .*$`, 'm'), `const ${name} = ${JSON.stringify(is)}`)

// Everything at once, and not one after the other as each file names the next.
const soon = [
  ...page.filter(f => f.endsWith('.js')).map(f => '/' + f),
  ...lib
    .all()
    .filter(p => !/^\/(gh|npm|@noble)\//.test(p))
    .map(p => new URL(outside(p)).href),
].filter(p => !p.endsWith('crypto.js'))
const html = texts['index.html'].replace(
  '</head>',
  soon.map(p => `  <link rel="modulepreload" href="${p}">\n`).join('') + '</head>',
)
const sum = (s, as) => createHash('sha256').update(s).digest(as),
  version = sum([html, ...page.map(f => texts[f])].join('\0') + lib.all().join('\0'), 'hex').slice(0, 12)

rmSync(out, { recursive: true, force: true })
mkdirSync(join(out, 'src/page'), { recursive: true })
for (const f of page) writeFileSync(join(out, f), f === 'index.html' ? html : texts[f])
writeFileSync(
  join(out, 'sw.js'),
  fill(
    fill(
      fill(read('sw.js'), 'VERSION', version),
      'PAGE',
      page.map(f => (f === 'index.html' ? '/' : '/' + f)),
    ),
    'LIBS',
    lib.all().map(p => new URL(outside(p)).href),
  ),
)
writeFileSync(join(out, 'llms.txt'), read('llms.txt'))
cpSync(join(ROOT, 'icons'), join(out, 'icons'), { recursive: true })
if (process.argv[2]) cpSync(process.argv[2], out, { recursive: true })

const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(texts['index.html'])[1],
  cdn = 'https://esm.sh https://cdn.jsdelivr.net'
const rules = `default-src 'none'; script-src 'self' 'unsafe-eval' 'sha256-${sum(map, 'base64')}' ${cdn}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src https://cdn.jsdelivr.net; connect-src 'self' ${cdn} ${RELAY} ${RELAY.replace(/^http/, 'ws')}; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
const headers = {
  'content-security-policy': rules,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'cross-origin-opener-policy': 'same-origin',
}
writeFileSync(
  join(out, 'vercel.json'),
  JSON.stringify(
    {
      // A place on a board, written as a path: the page itself finds its way there.
      rewrites: [{ source: '/:place((?!.*\\.).+)', destination: '/index.html' }],
      headers: [
        { source: '/(.*)', headers: Object.entries(headers).map(([key, value]) => ({ key, value })) },
        { source: '/sw.js', headers: [{ key: 'cache-control', value: 'no-cache' }] },
      ],
    },
    null,
    2,
  ) + '\n',
)
console.log(`dist, ${page.length} files, version ${version}`)
process.exit()
