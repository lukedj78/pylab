// A line diff for short programs (an exercise against its solution): the longest common subsequence of lines,
// quadratic in the lines, which is plenty below a few hundred.

type DiffLine =
  | { kind: 'same'; text: string; oldNumber: number; newNumber: number }
  | { kind: 'removed'; text: string; oldNumber: number }
  | { kind: 'added'; text: string; newNumber: number }

/** One row of a side-by-side diff: the old line at the start, the new one at the end, either missing. */
type DiffRow = { key: string; before?: DiffLine; after?: DiffLine }

const split = (text: string) => text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n')

/** The lines of `before` and `after` in order, each kept, removed or added. Trailing spaces don't count as a change. */
function diffLines(before: string, after: string): DiffLine[] {
  const a = split(before)
  const b = split(after)
  const same = (i: number, j: number) => a[i]!.trimEnd() === b[j]!.trimEnd()
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i]![j] = same(i, j) ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!)
  const lines: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(i, j)) {
      lines.push({ kind: 'same', text: b[j]!, oldNumber: i + 1, newNumber: j + 1 })
      i++
      j++
    } else if (j < b.length && (i === a.length || table[i]![j + 1]! >= table[i + 1]![j]!)) {
      lines.push({ kind: 'added', text: b[j]!, newNumber: j + 1 })
      j++
    } else {
      lines.push({ kind: 'removed', text: a[i]!, oldNumber: i + 1 })
      i++
    }
  }
  // Within a change, removals first, as a unified diff reads.
  const ordered: DiffLine[] = []
  let added: DiffLine[] = []
  for (const line of lines) {
    if (line.kind === 'added') added.push(line)
    else if (line.kind === 'removed') ordered.push(line)
    else {
      ordered.push(...added, line)
      added = []
    }
  }
  return [...ordered, ...added]
}

/** The same lines paired for two columns: a change's removed and added lines side by side. */
function diffRows(lines: DiffLine[]): DiffRow[] {
  const rows: DiffRow[] = []
  let removed: DiffLine[] = []
  let added: DiffLine[] = []
  const flush = () => {
    for (let k = 0; k < Math.max(removed.length, added.length); k++) {
      const before = removed[k]
      const after = added[k]
      rows.push({ key: `c${before?.kind === 'removed' ? before.oldNumber : ''}:${after?.kind === 'added' ? after.newNumber : ''}`, before, after })
    }
    removed = []
    added = []
  }
  for (const line of lines) {
    if (line.kind === 'removed') removed.push(line)
    else if (line.kind === 'added') added.push(line)
    else {
      flush()
      rows.push({ key: `s${line.oldNumber}:${line.newNumber}`, before: line, after: line })
    }
  }
  flush()
  return rows
}

export { diffLines, diffRows }
export type { DiffLine, DiffRow }
