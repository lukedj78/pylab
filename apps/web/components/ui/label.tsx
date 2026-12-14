import { Label as LabelPrimitive } from '@ui-sdk/react/label'
import { cva } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

type LabelVariant = 'default' | 'choice' | 'card' | 'chip' | 'row'

type LabelProps = Omit<ComponentProps<typeof LabelPrimitive>, 'className'> & {
  variant?: LabelVariant
  className?: string
}

const labelVariants = cva(
  [
    'inline-flex items-center gap-2.5 text-sm font-label leading-label tracking-(--tracking-label) [text-transform:var(--label-transform)] text-foreground cursor-pointer select-none',
    'has-[[data-disabled]]:opacity-40 has-[[data-disabled]]:cursor-not-allowed',
    // After Keyframery's: colour and fade in 180ms.
    'transition-[color,opacity] duration-[calc(180ms*var(--motion-speed))] ease-out motion-reduce:transition-none!',
  ],
  {
    variants: {
      variant: {
        // Wrapping a checkbox, radio or switch, the words name an option, not a field.
        default:
          'has-[>:is(.c-checkbox,.c-radio,.c-switch)]:font-control has-[>:is(.c-checkbox,.c-radio,.c-switch)]:tracking-[0] has-[>:is(.c-checkbox,.c-radio,.c-switch)]:normal-case',
        // A line of text around a checkbox or a switch: body size, regular weight and tracking, 50% faded when disabled.
        choice:
          'text-body font-regular leading-body tracking-body normal-case has-[[data-disabled]]:opacity-50',
        // A tile around one option (a checkbox, a radio or a switch and its words): the edge takes the checked colour.
        // In a RadioGroup `cards` the group's one ring glides to the chosen tile, so the tile's own edge hides.
        card:
          'relative items-start gap-3 p-4 rounded-surface border border-border has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--ring) transition-[color,opacity,border-color,scale] has-data-checked:border-(--checked) in-data-ring:has-data-checked:border-transparent not-has-data-disabled:active:scale-[0.98]',
        // A chip around one option; the control inside is hidden or shows only once chosen. Chosen, it takes the selected fill.
        chip:
          'relative justify-center gap-1.5 px-3 py-1.5 rounded-sm border border-border transition-[color,opacity,background-color,border-color,scale] has-data-checked:border-(--selected) has-data-checked:bg-(--selected) has-data-checked:text-(--selected-foreground) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--ring) not-has-data-disabled:active:scale-[0.96]',
        // A full-width row in a list (a CheckboxGroup or RadioGroup `list`, or a plain box): the words at one end, the control at the other.
        row: 'w-full justify-between px-4 py-3 not-first:border-t not-first:border-border-muted',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

function Label({ variant, className, ...props }: LabelProps) {
  return (
    <LabelPrimitive
      data-variant={variant}
      className={cn(labelVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Label }
export type { LabelProps, LabelVariant }
