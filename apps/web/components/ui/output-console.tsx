'use client'

import { useEffect, useRef, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { CodeBlock, CodeBlockContent, CodeBlockHeader, CodeBlockLine, CodeBlockTitle } from '@/components/ui/code-block'

type OutputLine = { id: string; stream: 'stdout' | 'stderr'; text: string }

/**
 * What a program wrote, on the page's surface: stdout in the ink, stderr in the danger tone (and said so to a screen
 * reader). It scrolls after `maxLines` lines and keeps the newest in sight. `empty` shows when nothing was written.
 */
function OutputConsole({
  lines,
  title = 'Output',
  empty,
  maxLines = 12,
  labels = { stderr: 'error output' },
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'title'> & {
  lines: OutputLine[]
  title?: ReactNode
  empty?: ReactNode
  maxLines?: number
  labels?: { stderr: string }
}) {
  const scroller = useRef<HTMLPreElement>(null)
  const last = lines.at(-1)?.id
  useEffect(() => {
    const el = scroller.current
    if (el && last !== undefined) el.scrollTop = el.scrollHeight
  }, [last])
  return (
    <CodeBlock data-slot="output-console" variant="muted" className={cn('c-output-console', className)} {...props}>
      <CodeBlockHeader>
        <CodeBlockTitle>{title}</CodeBlockTitle>
      </CodeBlockHeader>
      <CodeBlockContent
        ref={scroller}
        wrap
        role="log"
        aria-label={typeof title === 'string' ? title : undefined}
        style={{ '--output-lines': maxLines } as CSSProperties}
        // 1.6 is the code's own leading; the padding is CodeBlockContent's.
        className="text-sm max-h-[calc(var(--output-lines)*1.6em+1.25rem)]"
      >
        {lines.length === 0 ? (
          <CodeBlockLine className="text-(--subtle-foreground) font-[family-name:var(--font-sans)]">{empty}</CodeBlockLine>
        ) : (
          lines.map((line) => (
            <CodeBlockLine key={line.id} variant={line.stream === 'stderr' ? 'error' : 'default'} data-stream={line.stream}>
              {line.stream === 'stderr' && <span className="sr-only">{labels.stderr}: </span>}
              {line.text}
            </CodeBlockLine>
          ))
        )}
      </CodeBlockContent>
    </CodeBlock>
  )
}

export { OutputConsole }
export type { OutputLine }
