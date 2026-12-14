'use client'

import { Button as ButtonPrimitive, type ButtonState } from '@ui-sdk/react/button'
import { cva } from 'class-variance-authority'
import type { ComponentProps, PointerEvent, ReactNode } from 'react'
import { cn } from '@/lib/cn'

type ButtonVariant = 'default' | 'secondary' | 'outline' | 'outline-brand' | 'ghost' | 'destructive' | 'destructive-outline' | 'brand' | 'brand-soft' | 'success-soft' | 'glow' | 'glow-soft' | 'link' | 'link-plain' | 'row' | 'dock' | 'cancel'
type ButtonSize = 'xs' | 'sm' | 'md' | 'default' | 'lg' | 'icon' | 'icon-sm' | 'icon-xs' | 'icon-lg' | 'inline'
/**
 * A CSS effect on top of the variant, all off under reduced motion: `ring` (an
 * outline that grows on hover), `shine` (a sheen that crosses once on hover),
 * `shimmer` (a sheen that crosses in a loop), `bounce` (a springy scale on
 * hover), `heartbeat` (a steady pulse) and `ripple` (a wave from the point
 * pressed; only `Button` sets that point, `buttonClass` alone can't).
 */
type ButtonEffect = 'ring' | 'shine' | 'shimmer' | 'bounce' | 'heartbeat' | 'ripple'

type ButtonProps = Omit<ComponentProps<typeof ButtonPrimitive>, 'className'> & {
  variant?: ButtonVariant
  size?: ButtonSize
  effect?: ButtonEffect
  className?: string
  /** Shows the waiting look from outside, for a button whose action another part runs (an alert dialog's Close). */
  pending?: boolean
}

// The `c-button…` names carry no style: they are hooks other stylesheets still target until they move to Tailwind.
const buttonVariants = cva(
  [
    // Exactly the design's control height, like the fields beside it: no vertical padding to add to it.
    // Relative: the pending spinner sits over the label.
    'c-button relative inline-flex items-center justify-center gap-2 min-h-(--control-height) px-5 py-0',
    'border border-transparent rounded-pill bg-transparent [font-family:inherit] [font-style:inherit] text-foreground',
    'text-sm font-control leading-label tracking-[0] whitespace-nowrap no-underline cursor-pointer',
    // Keyframery's button: colours 150ms on the out curve; a press goes to 0.96 in 90ms and springs back in
    // 260ms on the bounce curve. Every time is a base times the motion style's speed.
    '[transition:background-color_var(--motion-time)_var(--ease-out),color_var(--motion-time)_var(--ease-out),border-color_var(--motion-time)_var(--ease-out),scale_var(--press-time)_var(--ease-bounce)] motion-reduce:transition-none',
    '[--motion-time:calc(150ms*var(--motion-speed))] [--press-time:calc(260ms*var(--motion-speed))]',
    'not-data-disabled:not-data-pending:active:scale-[0.96] not-data-disabled:not-data-pending:active:[--press-time:calc(90ms*var(--motion-speed))]',
    '[&_svg]:size-4 [&_svg]:flex-none',
    'data-disabled:opacity-40 data-disabled:cursor-not-allowed',
    // Pending, after Keyframery's: the label rises out of sight and a spinner takes its place (see Button).
    'data-pending:cursor-progress',
  ],
  {
    variants: {
      variant: {
        default: 'c-button--default bg-(--primary) text-(--primary-foreground) not-data-disabled:hover:bg-[color-mix(in_srgb,var(--primary)_86%,var(--background))]',
        secondary:
          'border-halo bg-popover text-foreground not-data-disabled:hover:bg-[color-mix(in_srgb,var(--popover)_84%,var(--foreground))]',
        outline: [
          'border-foreground font-regular not-data-disabled:hover:bg-foreground not-data-disabled:hover:text-(--background)',
          // A filled badge inside (a cart's count) is the same ink as the filled button: it turns over with it.
          'not-data-disabled:hover:[&_[data-slot=badge][data-variant=solid]]:bg-(--background) not-data-disabled:hover:[&_[data-slot=badge][data-variant=solid]]:text-foreground',
        ],
        // The brand's outline: a 40px pill with the brand edge on the page's own fill, the link's colour and body
        // type (its weight, leading and tracking). It keeps its colours under the pointer: nothing turns over.
        'outline-brand': 'min-h-10 px-3.5 border-(--brand) bg-background text-(--link) font-regular leading-body tracking-[inherit]',
        ghost: 'font-regular not-data-disabled:hover:underline not-data-disabled:hover:underline-offset-[0.25em]',
        // A dialog footer's way out (Cancel): plain beside the action on a computer; on a phone, where the dialog is a
        // sheet and the two buttons share its foot, outlined like the action's partner.
        cancel: 'font-regular not-data-disabled:hover:underline not-data-disabled:hover:underline-offset-[0.25em] max-md:border-foreground max-md:not-data-disabled:hover:no-underline',
        destructive: 'bg-(--destructive) text-(--destructive-foreground) not-data-disabled:hover:bg-[color-mix(in_srgb,var(--destructive)_85%,var(--foreground))]',
        // A destructive action beside others, that must not be the loudest thing on the page (stop all agents).
        'destructive-outline':
          'border-(--destructive) text-(--destructive) font-regular not-data-disabled:hover:bg-(--destructive-soft)',
        // The brand's fill: the accent as the main action, where the main button is the ink.
        brand: 'bg-(--brand) text-(--brand-foreground) not-data-disabled:hover:bg-[color-mix(in_srgb,var(--brand)_86%,var(--background))]',
        // Soft fills: a tint of the tone with the tone's text on it, a deeper tint under the pointer. For a status action
        // beside others (approve, keep) that should not shout.
        'brand-soft':
          'bg-(--brand-soft) text-(--brand) not-data-disabled:hover:bg-[color-mix(in_srgb,var(--brand)_22%,var(--brand-soft))]',
        'success-soft':
          'bg-(--success-soft) text-(--success) not-data-disabled:hover:bg-[color-mix(in_srgb,var(--success)_22%,var(--success-soft))]',
        // The glow surface (the one expressive colour) as a fill, and as a soft tint (its text stays the page's ink).
        glow: 'bg-(--glow) text-(--glow-foreground) not-data-disabled:hover:bg-[color-mix(in_srgb,var(--glow)_86%,var(--background))]',
        'glow-soft':
          'bg-[color-mix(in_srgb,var(--glow)_30%,var(--background))] text-foreground not-data-disabled:hover:bg-[color-mix(in_srgb,var(--glow)_50%,var(--background))]',
        // A raised outline for a button docked to a corner of the screen: it fills with the ink on hover; a dot and a
        // count inside it turn over with it (they read `group-hover/dock`).
        dock: 'group/dock border-halo bg-popover font-regular shadow-popup not-data-disabled:hover:border-foreground not-data-disabled:hover:bg-foreground not-data-disabled:hover:text-background',
        // A row of a list of choices: square-cornered, text at the start, body weight and able to wrap; the current
        // one (aria-current="true") takes the selection's tint.
        row: 'justify-start gap-2.5 px-4 rounded-none text-start font-regular whitespace-normal aria-[current=true]:bg-selected aria-[current=true]:text-selected-foreground not-data-disabled:hover:underline not-data-disabled:hover:underline-offset-[0.25em]',
        link: [
          'min-h-0 p-0 border-0 rounded-none text-(--link) font-regular not-data-disabled:not-data-pending:active:scale-none',
          'underline underline-offset-[0.25em] decoration-[color-mix(in_srgb,var(--link)_45%,transparent)] not-data-disabled:hover:decoration-current',
        ],
        // A link that acts in place (show more, edit): the link's colour in a label's weight, body size, no underline
        // and no edge, with a touch target's height (44px) and a little room each side. It doesn't give under a press.
        'link-plain':
          'min-h-11 px-2 border-0 rounded-none text-(--link) text-body font-label leading-body tracking-[inherit] not-data-disabled:not-data-pending:active:scale-none',
      },
      // The sizes are the design's: --control-height-xs, -sm, -lg (themes/contract.md). The kit's designs set them a step
      // under or over --control-height (Paper's 36px gives 24, 32 and 48); a design may set its own (Fluently's lg is 56px).
      size: {
        xs: 'gap-1.5 min-h-(--control-height-xs) px-2.5 py-[3px] text-caption [&_svg]:size-3.5',
        // A link in a line of small text (a document beside who decided it): no height or padding of its own.
        inline: 'gap-1 min-h-0 p-0 text-caption [&_svg]:size-3.5',
        sm: 'min-h-(--control-height-sm) px-3.5',
        default: '',
        // The default height with 16px at the sides: a row of three actions beside a page's title, as People's boards draw them.
        md: 'px-4',
        lg: 'min-h-(--control-height-lg) px-7',
        // An icon button is a square whatever row it sits in: a fixed height, not only a minimum.
        icon: 'c-button--size-icon size-(--control-height) p-0 flex-none aspect-square',
        'icon-sm': 'c-button--size-icon-sm size-(--control-height-sm) min-h-(--control-height-sm) p-0 flex-none aspect-square [&_svg]:size-4',
        'icon-xs': 'c-button--size-icon-xs size-(--control-height-xs) min-h-(--control-height-xs) p-0 flex-none aspect-square [&_svg]:size-3.5',
        // As tall as lg, as shadcn's icon-lg is as tall as its lg.
        'icon-lg': 'c-button--size-icon-lg size-(--control-height-lg) min-h-(--control-height-lg) p-0 flex-none aspect-square [&_svg]:size-5',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

// The effects, on top of a variant. The sheens and the ripple are drawn in the button's own text colour, so they
// show on any fill and in any design. Under reduced motion they stay still: the ring shows without growing, the
// rest are off. Their keyframes (kit-button-*) are in app/globals.css.
const sheen =
  "relative overflow-hidden isolate before:content-[''] before:absolute before:inset-0 before:-z-1 before:pointer-events-none before:[translate:-100%_0] before:bg-[linear-gradient(110deg,transparent_35%,color-mix(in_srgb,currentColor_22%,transparent)_50%,transparent_65%)] motion-reduce:before:hidden"
const effects: Record<ButtonEffect, string> = {
  ring: [
    'outline-2 outline-solid outline-transparent outline-offset-0',
    '[transition:background-color_var(--motion-time)_var(--ease-out),color_var(--motion-time)_var(--ease-out),border-color_var(--motion-time)_var(--ease-out),outline-color_var(--motion-time)_var(--ease-out),outline-offset_var(--motion-time)_var(--ease-out),scale_var(--press-time)_var(--ease-bounce)]',
    'not-data-disabled:hover:outline-(--ring) not-data-disabled:hover:outline-offset-[3px] not-data-disabled:focus-visible:outline-(--ring) not-data-disabled:focus-visible:outline-offset-[3px]',
  ].join(' '),
  shine: cn(
    sheen,
    'before:[transition:translate_calc(640ms*var(--motion-speed))_var(--ease-out)] not-data-disabled:hover:before:[translate:100%_0]',
  ),
  shimmer: cn(sheen, 'before:animate-[kit-button-shimmer_calc(2400ms*var(--motion-speed))_linear_infinite]'),
  bounce:
    'not-data-disabled:not-data-pending:hover:animate-[kit-button-bounce_calc(640ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:animate-none!',
  heartbeat:
    'not-data-disabled:not-data-pending:animate-[kit-button-heartbeat_calc(1440ms*var(--motion-speed))_var(--ease-out)_infinite] motion-reduce:animate-none!',
  ripple: [
    "relative overflow-hidden isolate after:content-[''] after:absolute after:top-(--ripple-y,50%) after:left-(--ripple-x,50%) after:-z-1 after:w-[240%] after:aspect-square after:rounded-full",
    'after:bg-[color-mix(in_srgb,currentColor_28%,transparent)] after:[translate:-50%_-50%] after:scale-0 after:opacity-0 after:pointer-events-none',
    'data-rippling:after:animate-[kit-button-ripple_calc(640ms*var(--motion-speed))_var(--ease-out)] motion-reduce:after:hidden',
  ].join(' '),
}

function buttonClass({
  variant = 'default',
  size = 'default',
  effect,
  className,
}: {
  variant?: ButtonVariant
  size?: ButtonSize
  effect?: ButtonEffect
  className?: string
} = {}) {
  return cn(buttonVariants({ variant, size }), effect && effects[effect], className)
}

/**
 * Puts the ripple's origin where the pointer went down, then restarts its
 * animation. `data-rippling` stays afterwards: the wave ends invisible.
 */
function startRipple(event: PointerEvent<HTMLElement>) {
  const button = event.currentTarget
  const box = button.getBoundingClientRect()
  button.style.setProperty('--ripple-x', `${event.clientX - box.left}px`)
  button.style.setProperty('--ripple-y', `${event.clientY - box.top}px`)
  button.removeAttribute('data-rippling')
  // Reading layout between the two lets the same animation run again.
  void button.offsetWidth
  button.setAttribute('data-rippling', '')
}

// Only while the button waits is its content wrapped, so at rest it holds its children directly, as shadcn's does
// (`[&>svg]`, `has-[>svg]` find the icon). The wrapper passes the button's layout on (it fills the button and inherits
// its alignment, gap and direction), so what's inside lays out as if it weren't there. It arrives with the press and
// rises 6px out of a 4px blur and out of sight, 460ms on the glide curve.
const label = [
  'flex flex-[1_1_auto] self-stretch min-w-0 rounded-[inherit] [align-items:inherit] [justify-content:inherit] gap-[inherit] [flex-direction:inherit] [flex-wrap:inherit]',
  'transition-[opacity,translate,filter] duration-[calc(460ms*var(--motion-speed))] ease-glide opacity-0 [translate:0_-6px] blur-[4px] starting:opacity-100 starting:[translate:0_0] starting:blur-none motion-reduce:transition-none',
].join(' ')
// The spinner fades in over it (200ms) and turns once every 700ms.
const spinner =
  'pointer-events-none absolute inset-0 grid place-items-center opacity-100 starting:opacity-0 transition-opacity duration-[calc(200ms*var(--motion-speed))] ease-glide motion-reduce:transition-none'

function withLabel(content: ReactNode, pending: boolean) {
  if (content === undefined || content === null || !pending) return content
  return (
    <>
      <span data-slot="button-label" className={label}>
        {content}
      </span>
      <span data-slot="button-pending" aria-hidden="true" className={spinner}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="size-4 animate-[kit-spinner-turn_calc(700ms*var(--motion-speed))_linear_infinite] motion-reduce:animate-none!">
          <circle cx="8" cy="8" r="5.75" opacity="0.25" />
          <path d="M13.75 8A5.75 5.75 0 0 0 8 2.25" />
        </svg>
      </span>
    </>
  )
}

function Button({ variant, size, effect, className, onPointerDown, children, pending, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-variant={variant ?? 'default'}
      data-size={size ?? 'default'}
      data-effect={effect}
      className={buttonClass({ variant, size, effect, className })}
      onPointerDown={
        effect === 'ripple'
          ? (event: PointerEvent<HTMLButtonElement>) => {
              startRipple(event)
              onPointerDown?.(event)
            }
          : onPointerDown
      }
      {...props}
    >
      {(state: ButtonState) => withLabel(typeof children === 'function' ? children(state) : children, state.pending || pending === true)}
    </ButtonPrimitive>
  )
}

export { Button, buttonClass, buttonVariants }
export type { ButtonEffect, ButtonProps, ButtonSize, ButtonVariant }
