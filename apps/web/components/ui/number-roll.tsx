import type { CSSProperties } from 'react'
import { cn } from '@/lib/cn'

/**
 * A number whose digits roll to a new value, as a badge's count or a progress's percentage does (after
 * Keyframery's): one column of 0–9 per digit, moved to its digit, 500ms on the glide curve. Pass `value` for a bare
 * count, or `text` for one already formatted ("64%", "4.4 MB"): its digits roll and the rest stays put. Columns are
 * keyed by their place from the right, so the units stay the same column and roll. Screen readers read the text.
 */
function NumberRoll({ value, text, className }: { value?: number; text?: string; className?: string }) {
  const shown = text ?? String(Math.max(0, Math.round(value ?? 0)))
  const chars = shown.split('')
  return (
    <>
      <span data-slot="number-roll" aria-hidden="true" className={cn('inline-flex h-[1lh] overflow-hidden whitespace-pre tabular-nums', className)}>
        {chars.map((char, index) =>
          /\d/.test(char) ? (
            <span
              key={chars.length - index}
              data-slot="number-roll-digit"
              className="flex flex-col [translate:0_calc(var(--digit)*-1lh)] [transition:translate_calc(500ms*var(--motion-speed))_var(--ease-glide)] motion-reduce:transition-none!"
              style={{ '--digit': char } as CSSProperties}
            >
              {'0123456789'.split('').map((n) => (
                <span key={n} className="h-[1lh] text-center">
                  {n}
                </span>
              ))}
            </span>
          ) : (
            <span key={chars.length - index}>{char}</span>
          ),
        )}
      </span>
      <span className="sr-only">{shown}</span>
    </>
  )
}

export { NumberRoll }
