// Where one is in a table, and where its cells are.

/** The table around the caret: where it begins, how large it is, in which cell one stands, and whether nothing stands in that row. */
function inTable({ $head: h }) {
  for (let d = h.depth; d > 0; d--) {
    const t = h.node(d)
    if (t.type.name === 'table') {
      const row = h.index(d)
      return {
        pos: h.before(d),
        rows: t.childCount,
        cols: t.child(row).childCount,
        row,
        col: h.index(d + 1),
        bare: !t.child(row).textContent,
      }
    }
  }
}
/** The place at the end of what stands in a cell, or in the nearest one there is. */
function cellAt(table, pos, row, col) {
  const r = Math.max(0, Math.min(table.childCount - 1, row)),
    line = table.child(r),
    c = Math.max(0, Math.min(line.childCount - 1, col))
  let at = pos + 2
  for (let n = 0; n < r; n++) at += table.child(n).nodeSize
  for (let n = 0; n <= c; n++) at += line.child(n).nodeSize
  return at - 2
}
/** Is the first row a heading? */
const header = table => {
  const l = table.child(0)
  for (let n = 0; n < l.childCount; n++) if (l.child(n).type.name !== 'tableHeader') return false
  return true
}

export { inTable, cellAt, header }
