import {
  TooltipArrow as TooltipArrowPrimitive,
  TooltipContent as TooltipContentPrimitive,
  Tooltip as TooltipPrimitive,
  TooltipShortcut,
  TooltipTrigger as TooltipTriggerPrimitive,
} from '@ui-sdk/react/tooltip'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { buttonClass, type ButtonSize, type ButtonVariant } from '@/components/ui/button'
import { tooltipMotion } from '@/components/ui/popup'

// After shadcn's ui-sdk base (registry/bases/ui-sdk/ui/tooltip.tsx): it opens at once (`delay` 0), 4px from its
// trigger, with an arrow. Kit additions: the trigger's variant and size, the content's tone, shape and `arrow={false}`.
// The `c-tooltip…` names stay as hooks for other stylesheets.

type Styled<P> = Omit<P, 'className'> & { className?: string }

/** The root. It opens as soon as the pointer is over the trigger, as shadcn's does; `delay` waits instead. */
function Tooltip({ delay = 0, ...props }: ComponentProps<typeof TooltipPrimitive>) {
  return <TooltipPrimitive delay={delay} {...props} />
}

/**
 * The trigger. With a `variant` it is drawn as a button (as DropdownMenuTrigger is): one agent entry, no Button inside.
 * `inline` is for words or a mark that only explain themselves (a cut title, an agent's mark): no button look, the
 * focus ring of the design's small radius, so a keyboard reaches the tooltip too.
 */
function TooltipTrigger({
  className,
  variant,
  size = 'default',
  inline,
  ...props
}: Styled<ComponentProps<typeof TooltipTriggerPrimitive>> & { variant?: ButtonVariant; size?: ButtonSize; inline?: boolean }) {
  return (
    <TooltipTriggerPrimitive
      data-inline={inline ? '' : undefined}
      className={cn(
        variant && buttonClass({ variant, size }),
        inline && 'rounded-(--radius-check) outline-none focus-visible:ring-2 focus-visible:ring-(--ring)',
        className,
      )}
      {...props}
    />
  )
}

type TooltipTone = 'default' | 'surface' | 'danger'
type TooltipShape = 'default' | 'pill'

// The tone changes the fill only: the default is the inverted chip, `surface` the page's own popup surface with its
// edge, `danger` the destructive red.
const tones: Record<TooltipTone, string> = {
  default: 'bg-foreground text-(--background)',
  surface: 'border border-halo bg-popover text-foreground',
  danger: 'bg-(--destructive) text-(--destructive-foreground)',
}
const shapes: Record<TooltipShape, string> = {
  default: 'rounded-[var(--radius-sm)] px-2.5',
  pill: 'rounded-pill px-4',
}

// The tooltip's own point, in its fill. On the `surface` tone it carries the edge on its two outer sides.
const arrow = (
  <TooltipArrowPrimitive
    data-slot="tooltip-arrow"
    className={cn(
      'size-2 rotate-45 bg-inherit',
      'data-[side=bottom]:-top-1 data-[side=top]:-bottom-1 data-[side=left]:-right-1 data-[side=right]:-left-1',
      'in-data-[tone=surface]:border-halo in-data-[tone=surface]:data-[side=top]:border-e in-data-[tone=surface]:data-[side=top]:border-b in-data-[tone=surface]:data-[side=bottom]:border-s in-data-[tone=surface]:data-[side=bottom]:border-t in-data-[tone=surface]:data-[side=left]:border-e in-data-[tone=surface]:data-[side=left]:border-t in-data-[tone=surface]:data-[side=right]:border-s in-data-[tone=surface]:data-[side=right]:border-b',
      'transition-[top,left] duration-[calc(260ms*var(--motion-speed))] ease-glide motion-reduce:transition-none',
    )}
  />
)

type ContentChildren = ComponentProps<typeof TooltipContentPrimitive>['children']

// shadcn draws the arrow in every tooltip; a shared tooltip's children are a function of its state, so the arrow
// follows what it returns.
function withArrow(children: ContentChildren): ContentChildren {
  if (typeof children === 'function') {
    return (state) => (
      <>
        {children(state)}
        {arrow}
      </>
    )
  }
  return (
    <>
      {children}
      {arrow}
    </>
  )
}

function TooltipContent({
  className,
  children,
  side = 'top',
  sideOffset = 4,
  align = 'center',
  alignOffset = 0,
  tone = 'default',
  shape = 'default',
  arrow: showArrow = true,
  ...props
}: Styled<ComponentProps<typeof TooltipContentPrimitive>> & {
  tone?: TooltipTone
  shape?: TooltipShape
  /** `false` leaves the arrow out. */
  arrow?: boolean
}) {
  return (
    <TooltipContentPrimitive
      data-tone={tone}
      className={cn(
        // A white chip on the dark page: the one place the light surface flips.
        'c-tooltip m-0 flex max-w-[min(280px,var(--available-width))] items-center gap-2 overflow-visible py-1.5',
        tones[tone],
        shapes[shape],
        tone !== 'surface' && 'border-0',
        'shadow-popup text-sm font-control leading-label tracking-[0]',
        "[&_[data-slot=tooltip-shortcut]]:text-[color-mix(in_srgb,var(--background)_70%,var(--foreground))] [&_[data-slot=tooltip-shortcut]]:font-regular [&_[data-slot=tooltip-shortcut]]:[font-feature-settings:'tnum']",
        tooltipMotion,
        className,
      )}
      side={side}
      sideOffset={sideOffset}
      align={align}
      alignOffset={alignOffset}
      {...props}
    >
      {showArrow ? withArrow(children) : children}
    </TooltipContentPrimitive>
  )
}

function TooltipArrow({
  className,
  ...props
}: Styled<ComponentProps<typeof TooltipArrowPrimitive>>) {
  return (
    <TooltipArrowPrimitive
      className={cn(
        'size-2 rotate-45 bg-foreground',
        'data-[side=bottom]:-top-1 data-[side=top]:-bottom-1 data-[side=left]:-right-1 data-[side=right]:-left-1',
        // It follows a shared tooltip as it slides.
        'transition-[top,left] duration-[calc(260ms*var(--motion-speed))] ease-glide motion-reduce:transition-none',
        className,
      )}
      {...props}
    />
  )
}

export type { TooltipShape, TooltipTone }
export { Tooltip, TooltipArrow, TooltipContent, TooltipShortcut, TooltipTrigger }
