import test from 'node:test'
import is from 'node:assert/strict'
import { leads, routeIn } from '../src/page/address.js'

test('an address names a board, a folder and a paper', () => {
  is.deepEqual(routeIn(''), { board: '', desk: '', open: '' })
  is.deepEqual(routeIn('#/b/f/p'), { board: 'b', desk: 'f', open: 'p' })
  is.deepEqual(routeIn('#/b/-/p'), { board: 'b', desk: '', open: 'p' })
  is.deepEqual(routeIn('#/mcp%3A1/f/'), { board: 'mcp:1', desk: 'f', open: '' })
  is.equal(routeIn('#/b/50%').desk, '50%')
})

test('a paper alone is an address as well, as papers name one another', () => {
  is.deepEqual(routeIn('#k3f9a2'), { board: '', desk: '', open: 'k3f9a2' })
})

test('a link stays inside when one has the board, and goes out otherwise', () => {
  const has = b => b === 'mine'
  is.deepEqual(leads('#k3f9a2', has), { paper: 'k3f9a2' })
  is.deepEqual(leads('https://any.example/#/mine/k3f9a2', has), { hash: '#/mine/k3f9a2' })
  is.deepEqual(leads('#/mine', has), { hash: '#/mine' })
  is.deepEqual(leads('https://any.example/#/other/x', has), { out: 'https://any.example/#/other/x' })
  is.deepEqual(leads('https://any.example/page#part', has), { out: 'https://any.example/page#part' })
  is.equal(leads('javascript:alert(1)', has), undefined)
  is.equal(leads('#/other/x', has), undefined)
})
