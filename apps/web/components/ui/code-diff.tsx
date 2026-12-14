'use client'

import { useMemo, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { CodeBlock, CodeBlockContent, CodeBlockHeader, CodeBlockLine, CodeBlockTitle } from '@/components/ui/code-block'
import { diffLines, diffRows, type DiffLine } from '@/components/ui/code-diff-lines'

type CodeDiffLabels = { removed: string; added: string }

const defaultLabels: CodeDiffLabels = { removed: 'removed', added: 'added' }

// One column of the side-by-side view shows one number: the other's column goes.
const oneNumber = (side: 'old' | 'new') =>
  cn(
    '[&>code]:grid-cols-[auto_1fr]! [&_[data-slot=code-block-line]]:col-span-2!',
    side === 'old' ? '[&_[data-side=new]]:hidden' : '[&_[data-side=old]]:hidden',
  )

function Line({ line, side, labels }: { line?: DiffLine; side: 'old' | 'new' | 'both'; labels: CodeDiffLabels }) {
  if (!line) return <CodeBlockLine data-filler="" aria-hidden="true" oldNumber={side === 'old' ? 0 : undefined} newNumber={side === 'new' ? 0 : undefined} className="[background:var(--page)] [&>[data-slot=code-block-line-number]]:invisible" />
  const variant = line.kind === 'same' ? 'default' : line.kind
  return (
    <CodeBlockLine
      variant={variant}
      oldNumber={line.kind !== 'added' && side !== 'new' ? line.oldNumber : undefined}
      newNumber={line.kind !== 'removed' && side !== 'old' ? line.newNumber : undefined}
    >
      {line.kind !== 'same' && <span className="sr-only">{labels[line.kind]}: </span>}
      {line.text}
    </CodeBlockLine>
  )
}

/**
 * A person's code against the reference solution, line by line: removed lines on the danger tint, added ones on the
 * success tint, with + and − for those who don't see colour (and the words, for screen readers). `layout="auto"`
 * shows two columns where there is room and one unified column where there isn't (a phone); `split` and `unified`
 * fix one. Show it only once the exercise is closed or the solution was asked for.
 */
function CodeDiff({
  before,
  after,
  beforeTitle = 'Your code',
  afterTitle = 'Solution',
  layout = 'auto',
  labels: labelsProp,
  className,
  ...props
}: ComponentProps<'div'> & {
  before: string
  after: string
  beforeTitle?: ReactNode
  afterTitle?: ReactNode
  layout?: 'auto' | 'split' | 'unified'
  labels?: Partial<CodeDiffLabels>
}) {
  const labels = { ...defaultLabels, ...labelsProp }
  const lines = useMemo(() => diffLines(before, after), [before, after])
  const rows = useMemo(() => diffRows(lines), [lines])

  const unified = (
    <CodeBlock tone="status" data-layout="unified" className={cn(layout === 'auto' && '@2xl/code-diff:hidden')}>
      <CodeBlockHeader>
        <CodeBlockTitle>
          {beforeTitle} → {afterTitle}
        </CodeBlockTitle>
      </CodeBlockHeader>
      <CodeBlockContent lineNumbers="split" className="text-sm">
        {lines.map((line) => (
          <Line key={`${line.kind}${'oldNumber' in line ? line.oldNumber : ''}:${'newNumber' in line ? line.newNumber : ''}`} line={line} side="both" labels={labels} />
        ))}
      </CodeBlockContent>
    </CodeBlock>
  )

  const split = (
    <div data-layout="split" className={cn('grid min-w-0 grid-cols-2 gap-3', layout === 'auto' && 'hidden @2xl/code-diff:grid')}>
      {(['old', 'new'] as const).map((side) => (
        <CodeBlock key={side} tone="status">
          <CodeBlockHeader>
            <CodeBlockTitle>{side === 'old' ? beforeTitle : afterTitle}</CodeBlockTitle>
          </CodeBlockHeader>
          <CodeBlockContent lineNumbers="split" className={cn('text-sm', oneNumber(side))}>
            {rows.map((row) => (
              <Line key={row.key} line={side === 'old' ? row.before : row.after} side={side} labels={labels} />
            ))}
          </CodeBlockContent>
        </CodeBlock>
      ))}
    </div>
  )

  return (
    <div data-slot="code-diff" className={cn('@container/code-diff min-w-0', className)} {...props}>
      {layout !== 'split' && unified}
      {layout !== 'unified' && split}
    </div>
  )
}

export { CodeDiff }
export type { CodeDiffLabels }
