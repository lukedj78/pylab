type CodeTokenKind = 'plain' | 'keyword' | 'name' | 'number' | 'string' | 'comment'

/** `at`: where the piece starts in the line, which names it (no two start at the same place). */
type CodeToken = { text: string; kind: CodeTokenKind; at: number }

const keywords = [
  'def', 'class', 'if', 'elif', 'else', 'not', 'return', 'for', 'in', 'while', 'and', 'or', 'import', 'from', 'as',
  'with', 'try', 'except', 'pass', 'lambda', 'True', 'False', 'None',
].join('|')

// In order of the groups: a comment, a string, a `def` or `class` with the name it defines, a keyword, a number.
const word = new RegExp(
  `(#.*$)|("[^"\\n]*"|'[^'\\n]*')|\\b(def|class)(\\s+)([A-Za-z_]\\w*)|\\b(${keywords})\\b|\\b(\\d+(?:\\.\\d+)?)\\b`,
  'gy',
)

/**
 * One line of Python as coloured pieces: keywords, the name a `def` or `class` gives, numbers, strings and comments.
 * It reads one line at a time and knows nothing of the rest of the language: enough for a few lines on a page that
 * show what code looks like, not for an editor (the kit's CodeEditor is CodeMirror).
 */
function highlightPython(line: string): CodeToken[] {
  const tokens: CodeToken[] = []
  let plain = ''
  let at = 0
  let index = 0
  const flush = () => {
    if (plain) tokens.push({ text: plain, kind: 'plain', at })
    plain = ''
  }
  while (index < line.length) {
    word.lastIndex = index
    const match = word.exec(line)
    if (!match) {
      // The sticky pattern matches only here: step one character and try again, keeping the plain text together.
      if (!plain) at = index
      plain += line[index]
      index += 1
      continue
    }
    flush()
    const [text, comment, string, defKeyword, space, name, keyword, number] = match
    if (comment) tokens.push({ text, kind: 'comment', at: index })
    else if (string) tokens.push({ text, kind: 'string', at: index })
    else if (defKeyword) {
      tokens.push({ text: defKeyword, kind: 'keyword', at: index })
      tokens.push({ text: space ?? ' ', kind: 'plain', at: index + defKeyword.length })
      tokens.push({ text: name ?? '', kind: 'name', at: index + defKeyword.length + (space?.length ?? 1) })
    } else if (keyword) tokens.push({ text, kind: 'keyword', at: index })
    else if (number) tokens.push({ text, kind: 'number', at: index })
    index += text.length
  }
  flush()
  return tokens
}

export { highlightPython }
export type { CodeToken, CodeTokenKind }
