// Whoever comes to a shared board has a name from the start: a random one, until they write their own.

const HOW =
  'Bold Brave Bright Calm Clever Cosy Curious Dapper Dizzy Early Gentle Happy Honest Jolly Kind Lucky Mellow Merry Nimble Patient Quick Quiet Shiny Sleepy Soft Sunny Swift Tidy Warm Wild Wise Witty'.split(
    ' ',
  )
const WHO =
  'Badger Bear Beaver Bee Cricket Crane Deer Dolphin Finch Firefly Fox Frog Gecko Hare Hedgehog Heron Koala Lark Lynx Magpie Mole Moth Otter Owl Panda Penguin Puffin Robin Seal Sparrow Swan Turtle'.split(
    ' ',
  )

const count = id => [...id].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
/** Always the same one for the same id. */
const randomName = id => {
  const n = count(id)
  return `${HOW[n % 32]} ${WHO[(n >>> 8) % 32]}`
}
/** The colour somebody has: one of the notes. */
const colourOf = id => 1 + ((count(id) >>> 16) % 5)
const cleanName = s =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)

export { randomName, colourOf, cleanName }
