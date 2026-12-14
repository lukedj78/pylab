'use client'

import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Icon } from '@/components/ui/icon'

type TestStatus = 'passed' | 'failed' | 'pending'

type TestResultsLabels = {
  passed: string
  failed: string
  pending: string
  expected: string
  received: string
  /** The name a hidden test reads instead of its own: its number only. */
  hidden: (number: number) => string
}

const defaultLabels: TestResultsLabels = {
  passed: 'Passed',
  failed: 'Failed',
  pending: 'Not run',
  expected: 'expected',
  received: 'got',
  hidden: (number) => `Hidden test ${number}`,
}

/**
 * The tests of one run, one row each, in the order they ran, on a surface with its `title` above them. The title
 * names the list.
 */
function TestResults({
  title = 'Tests',
  className,
  children,
  ...props
}: Omit<ComponentProps<'section'>, 'title'> & { title?: ReactNode }) {
  const titleId = useId()
  return (
    <section
      data-slot="test-results"
      aria-labelledby={titleId}
      className={cn('flex min-w-0 flex-col gap-2 p-4 border border-halo rounded-(--radius-surface) bg-(--card)', className)}
      {...props}
    >
      <h3 id={titleId} className="m-0 text-sm font-label leading-label tracking-(--tracking-label) text-foreground [text-transform:var(--label-transform)]">
        {title}
      </h3>
      <ul aria-labelledby={titleId} className="m-0 flex list-none flex-col gap-2 p-0">
        {children}
      </ul>
    </section>
  )
}

const mark: Record<TestStatus, 'check' | 'x' | 'minus'> = { passed: 'check', failed: 'x', pending: 'minus' }

/**
 * One test: its mark (a check, a cross, a dash before it runs), its name in the computer's type, and for a failure what
 * it expected and what it received. A `hidden` test shows only its `number` and outcome, never its name or values.
 * The outcome is a word for screen readers too, never the colour alone.
 */
function TestResult({
  status,
  name,
  number,
  hidden = false,
  expected,
  received,
  labels: labelsProp,
  className,
  ...props
}: Omit<ComponentProps<'li'>, 'children'> & {
  status: TestStatus
  name?: ReactNode
  /** 1-based, for a hidden test's name. */
  number?: number
  hidden?: boolean
  expected?: ReactNode
  received?: ReactNode
  labels?: Partial<TestResultsLabels>
}) {
  const labels = { ...defaultLabels, ...labelsProp }
  const showValues = status === 'failed' && !hidden && (expected !== undefined || received !== undefined)
  return (
    <li
      data-slot="test-result"
      data-status={status}
      data-hidden={hidden || undefined}
      className={cn(
        'grid grid-cols-[auto_1fr] items-baseline gap-x-2.5 gap-y-1 px-3 py-2.5 rounded-(--radius-sm) text-sm',
        'data-[status=passed]:bg-(--success-soft) data-[status=failed]:bg-(--destructive-soft)',
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'self-center inline-flex [&_svg]:size-4 [&_svg]:[--icon-size:16px]',
          status === 'passed' && 'text-(--success)',
          status === 'failed' && 'text-(--destructive)',
          status === 'pending' && 'text-(--subtle-foreground)',
        )}
      >
        <Icon name={mark[status]} />
      </span>
      <span className="flex min-w-0 items-baseline">
        <span
          data-slot="test-result-name"
          className={cn(
            'min-w-0 break-words font-[family-name:var(--font-mono)] tracking-[0] text-foreground',
            hidden && 'font-[family-name:var(--font-sans)] text-muted-foreground',
          )}
        >
          {hidden ? labels.hidden(number ?? 0) : name}
        </span>
        <span className="sr-only">: </span>
        <span data-slot="test-result-outcome" className="sr-only">
          {labels[status]}
        </span>
      </span>
      {showValues && (
        <dl className="col-start-2 m-0 grid grid-cols-[auto_1fr] gap-x-2 font-[family-name:var(--font-mono)] text-caption tracking-[0] text-muted-foreground">
          {expected !== undefined && (
            <>
              <dt>{labels.expected}</dt>
              <dd className="m-0 min-w-0 whitespace-pre-wrap break-words">{expected}</dd>
            </>
          )}
          {received !== undefined && (
            <>
              <dt>{labels.received}</dt>
              <dd className="m-0 min-w-0 whitespace-pre-wrap break-words">{received}</dd>
            </>
          )}
        </dl>
      )}
    </li>
  )
}

/**
 * The one celebration: every test passed. The success tint, a check, the words, the time it took, and the next step's
 * button in `action`. It fades in over 200ms and does nothing else.
 */
function TestResultsPassed({
  title = 'All tests passed',
  children,
  action,
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'title'> & { title?: ReactNode; action?: ReactNode }) {
  return (
    <Alert
      data-slot="test-results-passed"
      variant="success"
      appearance="soft-headline"
      role="status"
      className={cn(
        '[transition:opacity_calc(200ms*var(--motion-speed))_var(--ease-out)] starting:opacity-0 motion-reduce:transition-none',
        className,
      )}
      {...props}
    >
      <Icon name="circle-check" />
      <AlertTitle>{title}</AlertTitle>
      {children !== undefined && <AlertDescription className="font-[family-name:var(--font-mono)] tracking-[0]">{children}</AlertDescription>}
      {action !== undefined && <AlertAction>{action}</AlertAction>}
    </Alert>
  )
}

export { TestResult, TestResults, TestResultsPassed }
export type { TestResultsLabels, TestStatus }
