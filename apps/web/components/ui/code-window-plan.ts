type CodeTypingPlan = {
  /** The start of each line's typing, in the order of the lines. */
  starts: number[]
  /** Milliseconds a character takes to type. */
  speed: number
  /** When the typing is done: the tests turn green from here. A page can wait for it too (a rail that draws after). */
  done: number
}

/**
 * The timeline of a code window that types itself: the first line starts after `delay`, each line takes `speed` ms a
 * character, and the next starts `gap` ms after the one before is done.
 */
function codeTypingPlan(lines: string[], { delay = 600, speed = 30, gap = 80 } = {}): CodeTypingPlan {
  let at = delay
  const starts = lines.map((line) => {
    const start = at
    at += line.length * speed + gap
    return start
  })
  return { starts, done: at, speed }
}

export { codeTypingPlan }
export type { CodeTypingPlan }
