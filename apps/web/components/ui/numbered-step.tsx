import { createElement, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Badge } from '@/components/ui/badge'

type NumberedStepsProps = ComponentProps<'ol'> & {
  /** How many steps stand side by side from the `lg` width up; one under another before it. */
  columns?: 1 | 2 | 3 | 4
}

const columnClass: Record<NonNullable<NumberedStepsProps['columns']>, string> = {
  1: '',
  2: 'lg:grid-cols-2',
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
}

/**
 * The list the steps go in: an ordered list without its own markers (so it says `role="list"`, which Safari keeps only
 * then), the steps spaced and, from `lg`, in columns.
 */
function NumberedSteps({ columns = 3, className, ...props }: NumberedStepsProps) {
  return (
    <ol
      role="list"
      data-slot="numbered-steps"
      className={cn('m-0 grid list-none gap-8 p-0 lg:gap-12', columnClass[columns], className)}
      {...props}
    />
  )
}

type NumberedStepProps = Omit<ComponentProps<'li'>, 'title'> & {
  /** Its place in the list, from 1: drawn with two digits (`01`). The list itself already says the order to a screen reader. */
  number: number
  /** What the step is, in a few words: its heading. */
  title: ReactNode
  /** The heading's level, 3 by default (steps under a section's `h2`). */
  headingLevel?: 2 | 3 | 4 | 5 | 6
}

/**
 * One step of how something works: a numbered badge, a title and a short text (its children). For a few steps in a
 * row that explain a process (a test, lessons, an exam), not for a task list a person ticks off.
 */
function NumberedStep({ number, title, headingLevel = 3, className, children, ...props }: NumberedStepProps) {
  return (
    <li data-slot="numbered-step" className={cn('flex flex-col gap-3', className)} {...props}>
      <Badge
        variant="info"
        shape="square"
        aria-hidden="true"
        className="size-9 animate-none justify-center p-0 font-mono text-sm font-(--font-weight-heading)"
      >
        {String(number).padStart(2, '0')}
      </Badge>
      {createElement(
        `h${headingLevel}`,
        { className: 'm-0 text-[length:calc(var(--text-subheading)+2px)] leading-[1.3] font-(--font-weight-heading) text-foreground' },
        title,
      )}
      <p className="m-0 text-body leading-[1.6] text-muted-foreground">{children}</p>
    </li>
  )
}

export { NumberedStep, NumberedSteps }
export type { NumberedStepProps, NumberedStepsProps }
