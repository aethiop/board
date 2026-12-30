const PICTURE = /!\[([^\]\n]*)\]\(pic:([a-z0-9]+)\.(\d+)x(\d+)\)/g
const ONLY_PICTURES = /^\s*(!\[[^\]]*\]\([^)]*\)\s*)+$/
/** Without the signs that make something bold or slanted. A sign that is meant as such stays, and so does the _ in a name_like_this. */
const unmarked = s =>
  s.replace(/(?<!\\)[*`~]|(?<![\\\p{L}\p{N}])_|(?<!\\)_(?![\p{L}\p{N}])/gu, '').replace(/\\([^\p{L}\p{N}\s])/gu, '$1')
/** What a paper is called: its first line, without the signs. */
const nameOf = text =>
  unmarked(
    (text.split('\n').find(l => l.trim() && !/^\s*!\[/.test(l)) ?? '')
      .replace(/^[#>\-*+\s]+(\[[ x]\]\s*)?/, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1'),
  )
    .trim()
    .slice(0, 160)
/** Its parts, as they stand one under the other. Code with empty lines in it is one part. */
const parts = text => text.trim().split(/\n\s*\n(?=(?:(?:(?!```)[\s\S])*```(?:(?!```)[\s\S])*```)*(?:(?!```)[\s\S])*$)/)
const bare = text => text.replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim()
/** The beginning: its name, the picture under it and the first thing it says. What is short is all of it. */
function gist(text) {
  const all = parts(text.trim().replace(/^(\s*#{1,6} [^\n]*)\n(?=\S)/, '$1\n\n'))
  if (all.length < 2 || (bare(text).length <= 260 && all.slice(1).every(p => !/^\s*(#|\||```|---)/.test(p)))) return text.trim()
  const out = []
  let said = false
  for (const p of all) {
    const head = /^\s*#/.test(p)
    if (out.length && (head || said)) break
    out.push(p)
    if (!head && !ONLY_PICTURES.test(p)) said = true
  }
  return out.join('\n\n')
}
const count = s => s.replace(/!\[[^\]]*\]\([^)]*\)|\]\([^)]*\)/g, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}’'-]*/gu)?.length ?? 0
/** How many words there are to read beyond the beginning. */
const beyond = text => Math.max(0, count(text) - count(gist(text)))
/** What is said without its name: the line that stands under it in a list. */
function said(text) {
  const g = parts(gist(text)).filter(p => !ONLY_PICTURES.test(p)),
    rest = /^\s*#/.test(g[0] ?? '') ? g.slice(1).join(' ') : ''
  return unmarked(
    bare(rest)
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^\s*([-*+>] )(\[[ x]\] )?/gm, ''),
  )
    .replace(/\s+/g, ' ')
    .trim()
}
/** The papers named in a text: [its name](#its id). */
const refsOf = text => [...new Set([...text.matchAll(/\]\(#([\w-]{1,40})\)/g)].map(m => m[1]))]
/** The sentence in which another paper is named. */
function sentence(text, id) {
  const mark = '\u0001',
    line = (text.split('\n').find(l => l.includes(`](#${id})`)) ?? '')
      .replaceAll(`](#${id})`, mark + '](x)')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^[#>\-*+\s]+(\[[ x]\]\s*)?/, '')
  return unmarked(line.split(/(?<=[.!?])\s+/).find(s => s.includes(mark)) ?? line)
    .replaceAll(mark, '')
    .trim()
    .slice(0, 240)
}
const tagsOf = text => [
  ...new Set(
    [
      ...text
        .replace(/```[\s\S]*?```|`[^`]*`|\]\([^)]*\)|https?:\/\/\S+/g, ' ')
        .matchAll(/(?<![\p{L}\p{N}_&/#])#(\p{L}[\p{L}\p{N}_-]*)/gu),
    ].map(m => m[1].toLowerCase()),
  ),
]
/** Markdown as the editor writes it, without what it writes only to be on the safe side. */
const clean = md =>
  md
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((s, i) =>
      i % 2
        ? s
        : s
            .replace(/ {2,}\n/g, '\n')
            .replace(/&lt;(?=[\s\d=-])/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;(?=\s)/g, '&')
            .replace(/^((?:!\[[^\]\n]*\]\([^)\n]*\)[ \t]*)+)\n(?=[^\s!])/gm, '$1\n\n')
            .replace(/(?<=[\p{L}\p{N}])\\_(?=[\p{L}\p{N}])/gu, '_'),
    )
    .join('')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
/** The same text, called something else. */
function called(text, name) {
  const l = text.split('\n'),
    n = l.findIndex(x => x.trim() && !/^\s*!\[/.test(x))
  if (n < 0) return `${text.trim()}\n\n## ${name}`.trim()
  l[n] = (/^\s*#+(?=\s|$)/.exec(l[n])?.[0].trim() ?? '##') + ' ' + name
  return l.join('\n')
}
/** For looking something up: small letters, and no accents. */
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export {
  PICTURE,
  ONLY_PICTURES,
  unmarked,
  nameOf,
  parts,
  bare,
  gist,
  count,
  beyond,
  said,
  refsOf,
  sentence,
  tagsOf,
  clean,
  called,
  plain,
}
