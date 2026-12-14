import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

/**
 * The strip under a code editor (its child, inside its frame): the run status at the start, the actions (Run, Reset,
 * Hint) at the end, on the success tint once every test passed (`tone`). Put the one Run button last, as `Button variant="brand"` with its shortcut in a `Kbd`; the others are ghosts.
 */
function RunBar({ tone = 'default', className, ...props }: ComponentProps<'div'> & { /** `success`: every test passed, on the success tint. */ tone?: 'default' | 'success' }) {
  return (
    <div
      data-slot="run-bar"
      data-tone={tone === 'default' ? undefined : tone}
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 border-t border-halo [background:var(--page)] font-[family-name:var(--font-sans)]',
        'data-[tone=success]:bg-(--success-soft) [transition:background-color_calc(200ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none',
        className,
      )}
      {...props}
    />
  )
}

/**
 * What the last run did, in the computer's type: `running…`, `3/5 tests passed · 42 ms`. Read out when it changes.
 * `tone` colours it once the run is over: `success` when every test passed, `destructive` on an error.
 */
function RunBarStatus({
  tone = 'default',
  className,
  ...props
}: ComponentProps<'p'> & { tone?: 'default' | 'success' | 'destructive' }) {
  return (
    <p
      data-slot="run-bar-status"
      data-tone={tone === 'default' ? undefined : tone}
      role="status"
      className={cn(
        'm-0 min-w-0 flex-1 truncate font-[family-name:var(--font-mono)] text-caption leading-label tracking-[0] text-muted-foreground',
        'data-[tone=success]:text-(--success) data-[tone=destructive]:text-(--destructive)',
        className,
      )}
      {...props}
    />
  )
}

/** The bar's buttons, at its end. */
function RunBarActions({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="run-bar-actions" className={cn('ms-auto flex shrink-0 items-center gap-2', className)} {...props} />
}

export { RunBar, RunBarActions, RunBarStatus }
