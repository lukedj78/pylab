import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { codeTypingPlan } from '@/components/ui/code-window-plan'
import { highlightPython, type CodeTokenKind } from '@/components/ui/code-window-highlight'

const tokenClass: Record<CodeTokenKind, string | undefined> = {
  plain: undefined,
  keyword: 'font-label text-violet',
  name: 'text-link',
  number: 'text-warning',
  string: 'text-success',
  comment: 'text-muted-foreground',
}

type CodeWindowProps = Omit<ComponentProps<'figure'>, 'children'> & {
  /** The file's name in the tab bar, like `lesson_3.py`. */
  file: ReactNode
  /** At the bar's end: a Badge with where the file belongs (`P2 · Functions`). */
  tag?: ReactNode
  /** The Python, one string a line. Short lines: the window is a picture of code, not an editor. */
  lines: string[]
  /** The heading over the tests (`Tests · 3 of 3`). */
  testsTitle: ReactNode
  /** The tests, one row each, every one passing: a tick that turns green once the code is written. */
  tests: string[]
  /**
   * `true` (the default): the lines type themselves one after another, then the ticks turn green, once, on arrival.
   * Under reduced motion the window is drawn finished, whatever this says. `false` draws it finished.
   */
  typing?: boolean
}

/**
 * A window with a file tab, a few lines of Python typed in one after another, and a list of tests whose ticks turn
 * green when the code is done: the lesson that writes itself, for the page that sells the product. It is a picture:
 * give it `aria-hidden` (the page says the same in words) or an `aria-label` that says what it shows, and keep real
 * controls out of it. It reads the surface tokens, so on a dark band it follows the band's own (put `className="dark"`
 * on the band, or the design's night scope).
 */
function CodeWindow({ file, tag, lines, testsTitle, tests, typing = true, className, style, ...props }: CodeWindowProps) {
  const plan = codeTypingPlan(lines)
  // Static content, drawn once: a repeated line (two `pass`, a blank one) still gets its own key.
  const rows = lines.map((line, id) => ({ id, line }))
  const checks = tests.map((test, id) => ({ id, test }))
  // Every time is scaled by --motion-speed, which the kit's own "reduce motion" setting sets to almost nothing, so the
  // window is finished at once there as well as under the system's setting (motion-safe).
  return (
    <figure
      data-slot="code-window"
      style={{ '--done': `${plan.done}ms`, '--speed': `${plan.speed}ms`, ...style } as CSSProperties}
      className={cn(
        'm-0 flex min-w-0 flex-col overflow-hidden rounded-surface border border-halo bg-(--card) text-foreground shadow-(--shadow-popup)',
        typing && 'motion-safe:animate-[kit-fade-in_calc(400ms*var(--motion-speed))_var(--ease-out)_calc(400ms*var(--motion-speed))_backwards]',
        className,
      )}
      {...props}
    >
      <div
        data-slot="code-window-bar"
        className="flex h-10 flex-none items-center justify-between gap-3 border-b border-halo px-4 font-mono"
      >
        <span data-slot="code-window-file" className="min-w-0 truncate text-caption text-subtle-foreground">
          {file}
        </span>
        {tag}
      </div>
      <pre
        data-slot="code-window-code"
        className="m-0 overflow-hidden px-[18px] pt-[18px] pb-1.5 font-mono text-[length:calc(var(--text-sm)-1px)] leading-[1.75] text-foreground sm:text-[length:calc(var(--text-sm)+1px)]"
      >
        <code className="flex flex-col">
          {rows.map(({ id, line }) => (
            <span key={id} className="flex">
              <span
                aria-hidden="true"
                className="mr-3.5 inline-block w-[22px] flex-none text-end text-subtle-foreground/70"
              >
                {id + 1}
              </span>
              <span
                className={cn(
                  'inline-block whitespace-pre',
                  typing &&
                    'motion-safe:animate-[kit-type-in_calc(var(--n)*var(--speed)*var(--motion-speed))_steps(var(--n))_calc(var(--at)*var(--motion-speed))_backwards]',
                )}
                style={{ '--n': line.length, '--at': `${plan.starts[id] ?? 0}ms` } as CSSProperties}
              >
                {highlightPython(line).map((token) => (
                  <span key={token.at} className={tokenClass[token.kind]}>
                    {token.text}
                  </span>
                ))}
              </span>
            </span>
          ))}
        </code>
      </pre>
      <div
        data-slot="code-window-tests"
        className="mx-[18px] mt-3 mb-[18px] flex flex-col gap-2 border-t border-halo pt-3.5 font-mono"
      >
        <div className="text-[length:calc(var(--text-caption)-1px)] font-label tracking-(--tracking-eyebrow) text-subtle-foreground uppercase">{testsTitle}</div>
        {checks.map(({ id, test }) => (
          <div
            key={id}
            data-slot="code-window-test"
            className={cn(
              'flex items-center gap-2.5 text-[length:calc(var(--text-sm)-1px)] text-foreground',
              typing &&
                'motion-safe:animate-[kit-fade-in_calc(200ms*var(--motion-speed))_var(--ease-out)_calc((var(--done)+var(--i)*120ms)*var(--motion-speed))_backwards]',
            )}
            style={{ '--i': id } as CSSProperties}
          >
            <span className="grid size-5 flex-none place-items-center rounded-full bg-success text-success-foreground">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className={cn(
                  'size-3',
                  typing &&
                    'motion-safe:[&_path]:animate-[kit-tick-in_calc(180ms*var(--motion-speed))_var(--ease-out)_calc((var(--done)+var(--i)*120ms+60ms)*var(--motion-speed))_backwards]',
                )}
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12.5l4.5 4.5L19 7" />
              </svg>
            </span>
            {test}
          </div>
        ))}
      </div>
    </figure>
  )
}

export { CodeWindow }
export type { CodeWindowProps }
