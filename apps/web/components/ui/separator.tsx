import { Separator as SeparatorPrimitive } from '@ui-sdk/react/separator'
import type { ComponentProps, CSSProperties } from 'react'
import { cn } from '@/lib/cn'
import { enterSeparator } from '@/components/ui/enter'

/** How the line is drawn: `solid`, `dashed`, `dotted`, or `faded` (clear at both ends). */
type SeparatorLineStyle = 'solid' | 'dashed' | 'dotted' | 'faded'
/**
 * The line's colour: `default` (a hairline), `strong` (a control's edge), `brand`, or `destructive` (a mark that must
 * stand out, as the Gantt's today line).
 */
type SeparatorTone = 'default' | 'strong' | 'brand' | 'destructive'

type SeparatorProps = Omit<ComponentProps<typeof SeparatorPrimitive>, 'className'> & {
  lineStyle?: SeparatorLineStyle
  tone?: SeparatorTone
  /** The line's thickness in pixels (1 by default). */
  thickness?: number
  className?: string
}

const line = [
  '[--separator-color:var(--border-muted)] [--separator-thickness:1px] m-0 border-0 bg-(--separator-color)',
  'data-[tone=strong]:[--separator-color:var(--border)] data-[tone=brand]:[--separator-color:var(--brand)] data-[tone=destructive]:[--separator-color:var(--destructive)]',
  'data-[orientation=horizontal]:h-(--separator-thickness) data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-(--separator-thickness) data-[orientation=vertical]:flex-none data-[orientation=vertical]:self-stretch',
  // Dashes and dots are a border, the only way to draw them that follows the thickness.
  'data-[line-style=dashed]:[--separator-line:dashed] data-[line-style=dotted]:[--separator-line:dotted] [&:is([data-line-style=dashed],[data-line-style=dotted])]:[background:none]',
  '[&:is([data-line-style=dashed],[data-line-style=dotted])]:data-[orientation=horizontal]:h-0 [&:is([data-line-style=dashed],[data-line-style=dotted])]:data-[orientation=horizontal]:[border-top:var(--separator-thickness)_var(--separator-line)_var(--separator-color)]',
  '[&:is([data-line-style=dashed],[data-line-style=dotted])]:data-[orientation=vertical]:w-0 [&:is([data-line-style=dashed],[data-line-style=dotted])]:data-[orientation=vertical]:[border-left:var(--separator-thickness)_var(--separator-line)_var(--separator-color)]',
  'data-[line-style=faded]:data-[orientation=horizontal]:[background:linear-gradient(to_right,transparent,var(--separator-color),transparent)] data-[line-style=faded]:data-[orientation=vertical]:[background:linear-gradient(to_bottom,transparent,var(--separator-color),transparent)]',
].join(' ')

function Separator({ decorative, lineStyle = 'solid', tone = 'default', thickness, className, style, ...props }: SeparatorProps) {
  return (
    <SeparatorPrimitive
      decorative={decorative}
      data-line-style={lineStyle}
      data-tone={tone}
      className={cn(
        line,
        enterSeparator,
        // After Keyframery's: a vertical line draws from the top (640ms); a line beside a label grows away from it, and
        // lines in a row start 40ms apart.
        'data-[orientation=vertical]:origin-top data-[orientation=vertical]:[animation-duration:calc(640ms*var(--motion-speed))]',
        'has-[+[data-slot=separator-label]]:flex-1 [[data-slot=separator-label]+&]:flex-1',
        'data-[orientation=horizontal]:has-[+[data-slot=separator-label]]:origin-right data-[orientation=horizontal]:[[data-slot=separator-label]+&]:origin-left',
        'rtl:data-[orientation=horizontal]:has-[+[data-slot=separator-label]]:origin-left rtl:data-[orientation=horizontal]:[[data-slot=separator-label]+&]:origin-right',
        'data-[orientation=vertical]:has-[+[data-slot=separator-label]]:origin-bottom data-[orientation=vertical]:[[data-slot=separator-label]+&]:origin-top',
        '[animation-delay:calc((min(sibling-index(),10)-1)*40ms*var(--motion-speed))]!',
        className,
      )}
      style={
        thickness === undefined
          ? style
          : ({ ...style, '--separator-thickness': `${thickness}px` } as CSSProperties)
      }
      {...props}
    />
  )
}

/**
 * Words or a mark between two lines ("or", a heading, a badge). The lines beside it grow away from it, and it comes in
 * after them (after Keyframery's: out of a 4px blur from 0.9, 420ms, 320ms late).
 */
function SeparatorLabel({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      data-slot="separator-label"
      className={cn(
        'flex-none',
        'animate-[kit-separator-label_calc(420ms*var(--motion-speed))_var(--ease-out)_calc(320ms*var(--motion-speed))_backwards] motion-reduce:animate-none!',
        className,
      )}
      {...props}
    />
  )
}

export { Separator, SeparatorLabel }
export type { SeparatorLineStyle, SeparatorProps, SeparatorTone }
