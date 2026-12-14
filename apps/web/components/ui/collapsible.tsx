import {
  Collapsible as CollapsiblePrimitive,
  CollapsiblePanel as CollapsiblePanelPrimitive,
  CollapsibleTrigger as CollapsibleTriggerPrimitive,
} from '@ui-sdk/react/collapsible'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { Icon } from '@/components/ui/icon'

type WithClassName<P> = Omit<P, 'className'> & { className?: string }

type CollapsibleProps = WithClassName<ComponentProps<typeof CollapsiblePrimitive>> & {
  /**
   * Bare by default, as shadcn's: lay it out with your own classes. A gap stacks the trigger and the panel in a grid,
   * each as wide as its content: default 16px, sm 8px, none when they touch (inside a menu).
   */
  gap?: 'default' | 'sm' | 'none'
}

const GAP = { default: 'gap-4', sm: 'gap-2', none: 'gap-0' } as const

function Collapsible({ className, gap, ...props }: CollapsibleProps) {
  return (
    <CollapsiblePrimitive
      data-gap={gap}
      // Plain classes, only with a gap: a caller's justify-items-stretch or gap-* must win (tailwind-merge
      // doesn't weigh a data-[…] variant against a plain class).
      className={cn(gap && ['grid justify-items-start', GAP[gap]], className)}
      {...props}
    />
  )
}

// After Keyframery's: colours in 150ms, and a press that gives a little and springs back.
const triggerMotion =
  '[transition:background-color_calc(150ms*var(--motion-speed))_var(--ease-out),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),scale_calc(220ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:transition-none!'
const triggerType = 'text-foreground [font-family:inherit] text-sm font-regular leading-label tracking-[0]'

const triggerVariants = {
  // A pill with a border: the trigger on its own. size="icon" makes it a square around the chevron.
  outline: [
    'min-h-(--control-height) py-2.5 ps-5 pe-4 rounded-pill border border-border bg-transparent',
    triggerType,
    triggerMotion,
    'not-data-disabled:hover:border-foreground not-data-disabled:hover:bg-accent not-data-disabled:active:scale-[0.98] data-open:bg-accent',
    'data-[size=icon]:aspect-square data-[size=icon]:px-0 data-[size=icon]:justify-center',
  ],
  // A row with no border, its chevron at the far end: a list of people, a section heading.
  ghost: [
    'min-h-(--control-height) py-2.5 px-2 rounded-sm border-0 bg-transparent',
    triggerType,
    triggerMotion,
    'not-data-disabled:hover:bg-accent not-data-disabled:active:scale-[0.98] data-open:bg-accent',
  ],
  // Words in the link's colour, underlined, with no frame: "Show the answer" under a question.
  link: [
    'min-h-0 p-0 border-0 bg-transparent underline underline-offset-[0.25em]',
    triggerType,
    'text-(--link)',
    triggerMotion,
    'not-data-disabled:active:scale-[0.98]',
  ],
  // None of its own look: for a trigger rendered as another kit part (a menu item) whose look shows instead.
  plain: [],
  // A section's heading (a card folded into a sheet's section): its words the whole width, the chevron at the top end.
  heading: ['flex w-full items-start gap-3 p-0 border-0 bg-transparent text-start [font:inherit] text-[inherit] cursor-pointer', triggerMotion],
}

type CollapsibleTriggerProps = WithClassName<ComponentProps<typeof CollapsibleTriggerPrimitive>> & {
  /** Bare by default, as shadcn's: no frame and no chevron. A variant dresses it and adds the turning chevron. */
  variant?: keyof typeof triggerVariants
  /** icon: a square holding only the chevron (name it with aria-label). */
  size?: 'default' | 'icon'
}

function CollapsibleTrigger({
  className,
  children,
  variant,
  size = 'default',
  ...props
}: CollapsibleTriggerProps) {
  if (variant === undefined) {
    return (
      <CollapsibleTriggerPrimitive className={cn(className)} {...props}>
        {children}
      </CollapsibleTriggerPrimitive>
    )
  }
  return (
    <CollapsibleTriggerPrimitive
      data-variant={variant === 'outline' ? undefined : variant}
      data-size={size === 'default' ? undefined : size}
      className={cn(
        'group/trigger',
        // A long label wraps inside its frame rather than running out of it.
        variant !== 'plain' && 'inline-flex max-w-full cursor-pointer items-center gap-2 text-start data-disabled:cursor-not-allowed data-disabled:opacity-40',
        triggerVariants[variant],
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          {typeof children === 'function' ? children(state) : children}
          {/* In a row (ghost, or a menu item) the chevron goes to the far end. */}
          <Icon
            name="chevron-down"
            className="size-4! flex-none text-(--icon) transition-[rotate] duration-[calc(480ms*var(--motion-speed))] ease-glide motion-reduce:transition-none group-data-open/trigger:rotate-180 group-data-[variant=ghost]/trigger:ms-auto group-data-[variant=plain]/trigger:ms-auto group-data-[variant=heading]/trigger:ms-auto"
          />
        </>
      )}
    </CollapsibleTriggerPrimitive>
  )
}

function CollapsibleContent({
  className,
  panelClassName,
  children,
  stack = false,
  ...props
}: WithClassName<ComponentProps<typeof CollapsiblePanelPrimitive>> & {
  /** Classes for the panel itself, the box whose height opens and closes; `className` lays out what is inside. */
  panelClassName?: string
  /** Its parts stacked 12px apart, as a card's (a folded card's content and foot). */
  stack?: boolean
}) {
  // The parts rise inside a clipped wrapper: the 8px they start below the panel would otherwise count in the height
  // the panel measures, and it would end 8px short of its content, then jump (as the Accordion's). The wrapper and
  // the panel leave 4px above, so a control set a little above its row (a Field's switch) isn't cut; the panel clips
  // only below, where its height moves. `className` goes on the wrapper, where shadcn's layout classes
  // (flex flex-col gap-2) reach the parts.
  const inner = cn('c-collapsible-motion -mt-1 overflow-clip pt-1', stack && 'grid gap-3', className)
  return (
    <CollapsiblePanelPrimitive
      className={cn(
        // After Keyframery's: the panel opens in 380ms on the out curve (closes in 260ms), and its parts come in
        // one after another, rising 8px out of a 4px blur, 40ms after it starts and 32ms apart.
        'h-(--collapsible-panel-height) justify-self-stretch [clip-path:inset(-4px_0_0_0)]',
        'transition-[height] duration-[calc(380ms*var(--motion-speed))] ease-out data-starting-style:h-0 data-ending-style:h-0 data-ending-style:duration-[calc(260ms*var(--motion-speed))]',
        '[&>.c-collapsible-motion>*]:transition-[opacity,translate,filter] [&>.c-collapsible-motion>*]:duration-[calc(420ms*var(--motion-speed))] [&>.c-collapsible-motion>*]:ease-glide',
        '[&>.c-collapsible-motion>*]:[transition-delay:calc(((min(sibling-index(),10)-1)*32ms+40ms)*var(--motion-speed))]',
        'data-starting-style:[&>.c-collapsible-motion>*]:translate-y-2 data-starting-style:[&>.c-collapsible-motion>*]:opacity-0 data-starting-style:[&>.c-collapsible-motion>*]:blur-[4px] data-starting-style:[&>.c-collapsible-motion>*]:transition-none',
        'data-ending-style:[&>.c-collapsible-motion>*]:opacity-0 data-ending-style:[&>.c-collapsible-motion>*]:blur-[4px] data-ending-style:[&>.c-collapsible-motion>*]:duration-[calc(150ms*var(--motion-speed))] data-ending-style:[&>.c-collapsible-motion>*]:ease-out data-ending-style:[&>.c-collapsible-motion>*]:[transition-delay:0ms]',
        'motion-reduce:transition-none! motion-reduce:[&>.c-collapsible-motion>*]:transition-none!',
        panelClassName,
      )}
      {...props}
    >
      {(state) => <div className={inner}>{typeof children === 'function' ? children(state) : children}</div>}
    </CollapsiblePanelPrimitive>
  )
}

export { Collapsible, CollapsibleContent, CollapsibleTrigger }
export type { CollapsibleProps, CollapsibleTriggerProps }
