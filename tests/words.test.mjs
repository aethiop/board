import test from 'node:test'
import is from 'node:assert/strict'
import { G } from './bench.mjs'

test('a paper is called what its first line says', () => {
  is.equal(G.nameOf('## The **window** seat\n\nMore'), 'The window seat')
  is.equal(G.nameOf('![a plan](pic:abc.10x10)\n\nUnder it'), 'Under it')
  is.equal(G.nameOf('- [ ] Buy [paint](#abc123)'), 'Buy paint')
  is.equal(G.nameOf('![only a picture](pic:abc.10x10)'), '')
  is.equal(G.nameOf('2 \\* 3'), '2 * 3')
  is.equal(G.nameOf('_Really_ first_try.txt and `code`'), 'Really first_try.txt and code')
})
test('the beginning is the name, the picture and the first thing said', () => {
  const long = 'word '.repeat(80).trim(),
    text = `## Light\n\n![](pic:abc.4x3)\n\nIt comes from the east.\n\n### More\n\n${long}`
  is.equal(G.gist(text), '## Light\n\n![](pic:abc.4x3)\n\nIt comes from the east.')
  is.equal(G.beyond(text), 81)
  is.equal(G.said(text), 'It comes from the east.')
  is.equal(G.gist('A few words'), 'A few words')
  is.equal(G.beyond('A few words'), 0)
  is.equal(
    G.gist(`## Light\nIt comes from the east.\n\n${long}`),
    '## Light\n\nIt comes from the east.',
    'also without an empty line under the name',
  )
})
test('names in a text lead somewhere', () => {
  const text = 'See [Light](#k3f9a2). Then [the wall](#abc123) and [Light](#k3f9a2), not [this](https://example.com/#x).'
  is.deepEqual(G.refsOf(text), ['k3f9a2', 'abc123'])
  is.equal(G.sentence(text, 'abc123'), 'Then the wall and Light, not this.')
  is.equal(G.sentence('- [ ] Ask about [the wall](#abc123)', 'abc123'), 'Ask about the wall')
})
test('tags are words after a #, and nothing else is', () => {
  is.deepEqual(G.tagsOf('#Colour and #first_try, `#no`, https://a.b/#no, [x](#no), a#no, #1'), ['colour', 'first_try'])
  is.deepEqual(G.tagsOf('## A heading\n\n#ሰንጠረዥ'), ['ሰንጠረዥ'])
})
test('Markdown comes out of the editor as one would write it', () => {
  is.equal(G.clean('a &lt; 3 &amp; b\\_c  \nnext\n\n\n\nlast '), 'a < 3 & b_c\nnext\n\nlast')
  is.equal(G.clean('`a &lt; b\\_c`'), '`a &lt; b\\_c`', 'code stays as it is')
})
test('a LEX is a stretch of keys', () => {
  const inside = (lex, k) => {
    const [a, b] = G.range(lex)
    return k >= a && k <= b
  }
  is.ok(inside({ '*': 'for|' }, 'for|abc'))
  is.ok(!inside({ '*': 'for|' }, 'against|abc'))
  is.ok(inside(undefined, 'anything'))
  is.ok(inside({ '>': 'b', '<': 'd' }, 'c'))
  is.ok(!inside({ '>': 'b', '<': 'd' }, 'e'))
})
