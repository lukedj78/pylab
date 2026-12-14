import {
  Checkbox as CheckboxPrimitive,
  CheckboxGroup as CheckboxGroupPrimitive,
  CheckboxIndicator,
} from '@ui-sdk/react/checkbox'
import { cva } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { Icon } from '@/components/ui/icon'

// Tailwind trial (21/11). The `c-checkbox…` names carry no style: they stay as hooks the blocks target.

type WithClassName<P> = Omit<P, 'className'> & { className?: string }

// Size: the box's side (default 18px). Tone: the colour of the edge and the fill. Shape: square or circle.
// `chip`: the box shows only once it is chosen, for a chip drawn by its Label (`variant="chip"`).
const checkboxVariants = cva('', {
  variants: {
    size: { default: '', sm: 'size-4', md: 'size-5', lg: 'size-6' },
    tone: {
      default: '',
      danger: '[--border:var(--destructive)] [--checked:var(--destructive)] [--checked-foreground:var(--destructive-foreground)]',
      success: '[--border:var(--success)] [--checked:var(--success)] [--checked-foreground:var(--success-foreground)]',
      info: '[--border:var(--info)] [--checked:var(--info)] [--checked-foreground:var(--info-foreground)]',
      warning: '[--border:var(--warning)] [--checked:var(--warning)] [--checked-foreground:var(--warning-foreground)]',
    },
    shape: { default: '', circle: 'rounded-full' },
    variant: {
      default: '',
      // A dashed edge in the accent colour (the edge reads --border, so it still fills when chosen).
      dashed: 'border-dashed [--border:var(--brand)]',
      // A bare icon that toggles (a heart, a star): no box, the icon takes the tone's colour once chosen and pops.
      icon: 'size-7 rounded-none border-transparent bg-transparent text-muted-foreground not-data-disabled:not-data-readonly:hover:border-transparent data-checked:border-transparent data-checked:bg-transparent data-checked:text-(--checked) data-checked:animate-[kit-icon-pop_calc(420ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:data-checked:animate-none',
      chip: 'not-data-checked:not-data-indeterminate:absolute not-data-checked:not-data-indeterminate:size-px not-data-checked:not-data-indeterminate:opacity-0 data-checked:size-4',
    },
  },
  defaultVariants: { size: 'default', tone: 'default', shape: 'default', variant: 'default' },
})

type CheckboxProps = WithClassName<ComponentProps<typeof CheckboxPrimitive>> & {
  size?: 'default' | 'sm' | 'md' | 'lg'
  tone?: 'default' | 'danger' | 'success' | 'info' | 'warning'
  shape?: 'default' | 'circle'
  variant?: 'default' | 'dashed' | 'icon' | 'chip'
}

function Checkbox({ className, children, size, tone, shape, variant, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive
      className={cn(
        'c-checkbox peer m-0 inline-grid size-[18px] flex-none cursor-pointer place-items-center p-0',
        'rounded-(--radius-check) border border-border bg-transparent text-(--checked-foreground)',
        // Keyframery's checkbox: colours 150ms on the out curve; a press gives to 0.86 and springs back, 200ms each
        // way on the bounce curve.
        '[transition:background-color_calc(150ms*var(--motion-speed))_var(--ease-out),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),scale_calc(200ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:transition-none',
        'not-data-disabled:not-data-readonly:active:scale-[0.86]',
        'not-data-disabled:not-data-readonly:hover:border-muted-foreground',
        'data-checked:border-checked data-checked:bg-checked data-indeterminate:border-checked data-indeterminate:bg-checked',
        'data-readonly:cursor-default data-disabled:cursor-not-allowed data-disabled:opacity-40',
        'data-invalid:border-(--destructive) data-invalid:outline-(--destructive) aria-invalid:border-(--destructive) aria-invalid:outline-(--destructive)',
        checkboxVariants({ size, tone, shape, variant }),
        className,
      )}
      {...props}
    >
      {children ?? (
        <CheckboxIndicator
          className={cn(
            // A heavier mark than the design's icons, to read at 14px on the filled box.
            'grid place-items-center [--icon-stroke:3] [&_svg]:size-3.5!',
            // After Keyframery's: the mark springs in from half its size while the check draws its stroke,
            // and shrinks away quickly when it goes. The dash of a mixed state grows out of its middle.
            'transition-[scale,opacity] duration-[calc(480ms*var(--motion-speed))] ease-bounce motion-reduce:transition-none',
            'data-starting-style:scale-50 data-starting-style:opacity-0 data-ending-style:scale-[0.6] data-ending-style:opacity-0 data-ending-style:duration-[calc(150ms*var(--motion-speed))] data-ending-style:ease-out',
            '[&_.c-checkbox-check_:is(path,polyline,line)]:[stroke-dasharray:30] [&_.c-checkbox-check_:is(path,polyline,line)]:[stroke-dashoffset:0] [&_.c-checkbox-check_:is(path,polyline,line)]:starting:[stroke-dashoffset:30]',
            '[&_.c-checkbox-check_:is(path,polyline,line)]:[transition:stroke-dashoffset_calc(260ms*var(--motion-speed))_var(--ease-out)_calc(70ms*var(--motion-speed))] motion-reduce:[&_.c-checkbox-check_:is(path,polyline,line)]:transition-none',
            '[&_.c-checkbox-mixed]:hidden data-indeterminate:[&_.c-checkbox-check]:hidden data-indeterminate:[&_.c-checkbox-mixed]:inline',
            'data-indeterminate:[&_.c-checkbox-mixed]:animate-[kit-dash-in_calc(480ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:[&_.c-checkbox-mixed]:animate-none',
          )}
        >
          <Icon name="check" className="c-checkbox-check" />
          <Icon name="minus" className="c-checkbox-mixed" />
        </CheckboxIndicator>
      )}
    </CheckboxPrimitive>
  )
}

type CheckboxGroupProps<T extends string = string> = WithClassName<
  ComponentProps<typeof CheckboxGroupPrimitive<T>>
> & {
  /** `columns`: two columns, read row by row, rows 28px apart (board R1x's fields to export). */
  orientation?: 'vertical' | 'horizontal' | 'columns'
  /**
   * `list`: the options are rows (Label `row`) inside one quiet edge, with dividers between them. `bleed`: the rows run
   * to a small card's edges (its 20px sides), with dividers between them and the chosen one tinted (boards R2c, R3n).
   */
  variant?: 'default' | 'list' | 'bleed'
}

function CheckboxGroup<T extends string = string>({
  className,
  orientation = 'vertical',
  variant = 'default',
  ...props
}: CheckboxGroupProps<T>) {
  return (
    <CheckboxGroupPrimitive<T>
      className={cn(
        'flex flex-col gap-3 data-[orientation=horizontal]:flex-row data-[orientation=horizontal]:flex-wrap data-[orientation=horizontal]:gap-x-6 data-[orientation=horizontal]:gap-y-2',
        'data-[orientation=columns]:grid data-[orientation=columns]:grid-cols-2 data-[orientation=columns]:gap-x-6 data-[orientation=columns]:gap-y-1 data-[orientation=columns]:[&>label]:min-h-7',
        'data-[variant=list]:gap-0 data-[variant=list]:rounded-surface data-[variant=list]:border data-[variant=list]:border-border-muted',
        'data-[variant=bleed]:gap-0 data-[variant=bleed]:-mx-5 data-[variant=bleed]:[&>label]:px-5 data-[variant=bleed]:[&>label:has([data-checked])]:bg-accent data-[variant=bleed]:[&_.c-field-content]:gap-0.5 data-[variant=bleed]:[&_.c-field-description]:text-caption',
        className,
      )}
      data-orientation={orientation}
      data-variant={variant}
      {...props}
    />
  )
}

export { Checkbox, CheckboxGroup }
export type { CheckboxGroupProps, CheckboxProps }
