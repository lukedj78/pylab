'use client'

import { useMemo, useState, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/button'
import { CodeBlock, CodeBlockContent, CodeBlockFooter, CodeBlockHeader } from '@/components/ui/code-block'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Icon } from '@/components/ui/icon'
import { parseTraceback, type OwnFile, type ParsedTraceback, type TracebackFrame } from '@/components/ui/traceback-parse'

type TracebackLabels = {
  /** A frame's place: "Line 4, in total". */
  frame: (frame: TracebackFrame) => string
  /** Read out after a frame's button, which moves the editor to its line. */
  goTo: string
  explain: string
  showRaw: string
  /** The same toggle's label while the full traceback is open. */
  hideRaw: string
  /** Frames in Python's or a library's code, folded into the full traceback. */
  hiddenFrames: (count: number) => string
}

const defaultLabels: TracebackLabels = {
  frame: (frame) => (frame.name ? `Line ${frame.line}, in ${frame.name}` : `Line ${frame.line}`),
  goTo: 'go to this line in your code',
  explain: 'Explain this error',
  showRaw: 'Show full traceback',
  hideRaw: 'Hide full traceback',
  hiddenFrames: (count) => (count === 1 ? '1 more step in Python’s own code' : `${count} more steps in Python’s own code`),
}

/**
 * A Python error made readable: the exception and its message on the danger tint, then the steps in the person's own
 * code, innermost last, each a button that moves the editor to its line (`onLineSelect`). Python's and libraries'
 * frames fold into the full traceback below. `onExplain` adds the "Explain this error" button, for a tutor.
 * Give it the traceback's text, or one already read with `parseTraceback`.
 */
function Traceback({
  traceback,
  ownFile,
  onLineSelect,
  onExplain,
  explaining = false,
  labels: labelsProp,
  children,
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'children'> & {
  traceback: string | ParsedTraceback
  ownFile?: OwnFile
  onLineSelect?: (line: number, frame: TracebackFrame) => void
  onExplain?: () => void
  /** The tutor is answering: the button waits. */
  explaining?: boolean
  labels?: Partial<TracebackLabels>
  /** Under the frames, above the footer: the tutor's answer. */
  children?: ReactNode
}) {
  const labels = { ...defaultLabels, ...labelsProp }
  const [rawOpen, setRawOpen] = useState(false)
  const parsed = useMemo(() => (typeof traceback === 'string' ? parseTraceback(traceback, ownFile) : traceback), [traceback, ownFile])
  const own = parsed.frames.filter((frame) => frame.own)
  const others = parsed.frames.length - own.length
  const innermost = own.at(-1)

  return (
    <CodeBlock data-slot="traceback" role="group" aria-label={`${parsed.type}${parsed.message ? `: ${parsed.message}` : ''}`} className={cn('c-traceback', className)} {...props}>
      <CodeBlockHeader className="flex-col items-start gap-1 pb-3 bg-(--destructive-soft) text-foreground">
        <span data-slot="traceback-type" className="font-[family-name:var(--font-mono)] font-label tracking-[0] text-(--destructive)">
          {parsed.type}
        </span>
        {parsed.message && (
          <span data-slot="traceback-message" className="whitespace-pre-wrap break-words font-[family-name:var(--font-mono)] tracking-[0] text-foreground">
            {parsed.message}
          </span>
        )}
      </CodeBlockHeader>

      {own.length > 0 && (
        <ol data-slot="traceback-frames" className="m-0 flex list-none flex-col p-0 py-1">
          {own.map((frame, index) => {
            const current = frame === innermost
            const body = (
              <span className="flex min-w-0 flex-col items-start gap-0.5 text-start">
                <span className="text-caption text-muted-foreground font-[family-name:var(--font-sans)]">{labels.frame(frame)}</span>
                {frame.source && <code className="max-w-full truncate font-[family-name:var(--font-mono)] text-sm tracking-[0] text-foreground">{frame.source}</code>}
              </span>
            )
            return (
              <li key={`${frame.file}:${frame.line}:${index}`} data-current={current || undefined} className="min-w-0 data-current:bg-(--destructive-soft)/60">
                {onLineSelect ? (
                  <Button variant="row" className="w-full py-2 h-auto" onClick={() => onLineSelect(frame.line, frame)}>
                    {body}
                    <span className="sr-only">, {labels.goTo}</span>
                    <Icon name="corner-down-left" className="ms-auto text-muted-foreground" />
                  </Button>
                ) : (
                  <div className="px-4 py-2">{body}</div>
                )}
              </li>
            )
          })}
        </ol>
      )}

      {children}

      <CodeBlockFooter className="flex-wrap gap-x-4 gap-y-2 pt-2 border-t border-halo">
        {onExplain && (
          <Button variant="ghost" size="sm" pending={explaining} onClick={onExplain}>
            <Icon name="sparkles" />
            {labels.explain}
          </Button>
        )}
        <Collapsible className="w-full grid gap-2" open={rawOpen} onOpenChange={setRawOpen}>
          <CollapsibleTrigger variant="link">
            {rawOpen ? labels.hideRaw : labels.showRaw}
            {others > 0 && <span className="text-muted-foreground"> · {labels.hiddenFrames(others)}</span>}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CodeBlock size="sm" variant="muted">
              <CodeBlockContent>{parsed.raw}</CodeBlockContent>
            </CodeBlock>
          </CollapsibleContent>
        </Collapsible>
      </CodeBlockFooter>
    </CodeBlock>
  )
}

export { Traceback }
export type { TracebackLabels }
