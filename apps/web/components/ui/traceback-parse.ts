// Reads a Python traceback (CPython's or Pyodide's) into its parts: the exception, its message and the frames, the
// innermost last. Only the last exception of a chain counts ("During handling of the above exception…"), since that
// is the one the program died of.

type TracebackFrame = {
  file: string
  /** 1-based. */
  line: number
  /** The function, `<module>` at the top level; absent for a syntax error. */
  name?: string
  /** The line's code as Python printed it, without the caret lines under it. */
  source?: string
  /** A line of the person's own code, rather than Python's or a library's. */
  own: boolean
}

type ParsedTraceback = {
  type: string
  message: string
  frames: TracebackFrame[]
  /** The text it was read from. */
  raw: string
}

type OwnFile = string | ((file: string) => boolean)

const notOurs = /^<frozen |\/lib\/python|site-packages|\/pyodide\//

const ownTest = (ownFile: OwnFile | undefined) => {
  if (typeof ownFile === 'function') return ownFile
  if (typeof ownFile === 'string') return (file: string) => file === ownFile
  return (file: string) => !notOurs.test(file)
}

const frameLine = /^\s*File "(.+?)", line (\d+)(?:, in (.+))?\s*$/
const caretLine = /^\s*[\^~\s]+$/
const exceptionLine = /^([A-Za-z_][\w.]*)(?::\s?(.*))?$/

/** Reads a traceback's text; `ownFile` names the person's file (by default, any file not Python's or a library's). */
function parseTraceback(text: string, ownFile?: OwnFile): ParsedTraceback {
  const isOwn = ownTest(ownFile)
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n')
  let start = 0
  lines.forEach((line, index) => {
    if (line.startsWith('Traceback (most recent call last)')) start = index + 1
  })
  const frames: TracebackFrame[] = []
  let type = ''
  let message = ''
  for (let index = start; index < lines.length; index++) {
    const line = lines[index]!
    const frame = frameLine.exec(line)
    if (frame) {
      frames.push({ file: frame[1]!, line: Number(frame[2]), name: frame[3]?.trim(), own: isOwn(frame[1]!) })
      continue
    }
    if (/^\s/.test(line)) {
      const last = frames.at(-1)
      if (last && last.source === undefined && !caretLine.test(line) && line.trim()) last.source = line.trim()
      continue
    }
    const exception = exceptionLine.exec(line)
    if (exception) {
      type = exception[1]!
      message = [exception[2] ?? '', ...lines.slice(index + 1)].join('\n').trim()
      break
    }
  }
  if (!type) {
    const lastLine = lines.at(-1) ?? ''
    const colon = lastLine.indexOf(':')
    type = colon > 0 ? lastLine.slice(0, colon).trim() : lastLine.trim() || 'Error'
    message = colon > 0 ? lastLine.slice(colon + 1).trim() : ''
  }
  return { type, message, frames, raw: text }
}

/** The innermost frame in the person's own code: the line to point the editor at. */
function ownLine(traceback: ParsedTraceback): TracebackFrame | undefined {
  return traceback.frames.filter((frame) => frame.own).at(-1)
}

export { ownLine, parseTraceback }
export type { OwnFile, ParsedTraceback, TracebackFrame }

/** Shows a traceback under the file name the person sees on the editor's tab, not the one the sandbox ran it as. */
function renameTracebackFile(text: string, from: string, to: string): string {
  return text.split(`File "${from}"`).join(`File "${to}"`)
}

export { renameTracebackFile }
