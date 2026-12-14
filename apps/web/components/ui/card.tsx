import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { renderAs, type RenderProp } from '@/lib/render'
import { enterCard, enterCardAction, enterCardContent, enterCardDescription, enterCardFooter, enterCardHeader, enterCardTitle } from '@/components/ui/enter'

type CardVariant = 'outline' | 'plain' | 'section' | 'soft' | 'tile' | 'tint' | 'tint-outline'
/** `sm`: the dense card of product screens (16px above, 20px on the sides and below, 16px between parts; a 14px semibold title, its 13px line 2px under it). */
type CardSize = 'default' | 'sm' | 'xs'

type CardProps = ComponentProps<'div'> & {
  variant?: CardVariant
  size?: CardSize
  /** Renders the card as this element, so the whole card is one link or button: `render={<a href="/issues/9" />}`. */
  render?: RenderProp
  /** `bare`: on a phone (under 768px) no frame, fill or padding, its content straight on the page (People's F1). */
  phone?: 'bare'
}

const cardVariants: Record<CardVariant, string> = {
  outline:
    'c-card--outline p-(--card-padding) border border-halo rounded-surface bg-(--card) [&>.c-card-footer]:pt-(--space-24) [&>.c-card-footer]:border-t [&>.c-card-footer]:border-t-border-muted [&>form>.c-card-footer]:pt-(--space-24) [&>form>.c-card-footer]:border-t [&>form>.c-card-footer]:border-t-border-muted',
  // A callout card: the brand's soft tint for a surface and no edge (an open call, a tip beside a form).
  soft: 'p-(--card-padding) border border-transparent rounded-surface bg-(--brand-soft) [&>.c-card-footer]:pt-(--space-24)',
  // Product UI Mockup: the image leads, framed by the violet halo. A real border instead of an inset shadow,
  // so the full-bleed image can't paint over it.
  tile: [
    'gap-(--space-16) pb-(--card-padding) overflow-hidden border border-halo rounded-[var(--radius-feature)] bg-(--card) shadow-(--shadow-glow)',
    '[&>:not(.c-card-media)]:px-(--card-padding) [&>:first-child:not(.c-card-media)]:pt-(--card-padding)',
    '[&>.c-card-media]:mb-(--space-8) [&>.c-card-media]:rounded-none [&>.c-card-media]:border-b [&>.c-card-media]:border-b-border-muted [&>.c-card-media>[data-slot=aspect-ratio]]:rounded-none!',
  ].join(' '),
  // A stage for a picture (a status code, a ring, a cut line): the nearest `tint-*`'s soft fill over the card, its line
  // as the edge, the feature radius, and the content centred in a column (36px above, 28px round it, 22px apart; 28px
  // above, 16px round it, 18px apart on a phone). `tint-outline` keeps the card's own fill, for a page whose canvas is
  // already tinted (the site). A `@container`, so what is drawn on it can size itself to the stage.
  tint: 'c-card--tint @container items-center justify-center text-center gap-[22px] px-7 pt-9 pb-7 rounded-feature [background:linear-gradient(var(--tint-soft,var(--accent)),var(--tint-soft,var(--accent))),var(--card)] shadow-[inset_0_0_0_1px_var(--tint-line,var(--halo))] max-sm:gap-[18px] max-sm:px-4 max-sm:pt-7 max-sm:pb-[18px]',
  'tint-outline': 'c-card--tint @container items-center justify-center text-center gap-[22px] px-7 pt-9 pb-7 rounded-feature bg-(--card) shadow-[inset_0_0_0_1px_var(--tint-line,var(--halo))] max-sm:gap-[18px] max-sm:px-4 max-sm:pt-7 max-sm:pb-[18px]',
  // One section of a sheet or a long panel (People's record on a phone): no frame, the whole width, a rule above it
  // and 16px round its content; its parts 12px apart.
  // People's bled lists keep to its 16px: their rows run to its edges, an outlined row stays a card inside them.
  section: [
    'c-card--section gap-3 p-(--space-16) border-t border-border-muted',
    '[&_[data-slot=item-group][data-bleed]]:-mx-4 [&_[data-slot=item-group][data-bleed]>[data-slot=item]]:px-4',
    '[&_[data-slot=item-group][data-bleed]>[data-slot=item][data-variant=outline]]:mx-4 [&_[data-slot=item-group][data-bleed]>[data-slot=item][data-variant=outline]]:rounded-sm',
  ].join(' '),
  // Feature Column: a typographic block, no surface.
  plain: 'gap-(--space-16) [&>svg:first-child]:size-6 [&>svg:first-child]:[--icon-size:24px] [&>svg:first-child]:flex-none [&>svg:first-child]:text-(--brand)',
}

// The small size, after People's screens: the outline card's padding, the tile's text inset and the footer's rule
// come closer; the footer sits 12px from its rule and from the card's edge.
const small = [
  'data-[size=sm]:gap-(--space-16)',
  'data-[size=sm]:data-[variant=outline]:px-(--card-padding-sm) data-[size=sm]:data-[variant=outline]:pt-(--space-16) data-[size=sm]:data-[variant=outline]:pb-(--card-padding-sm)',
  'data-[size=sm]:data-[variant=soft]:px-(--card-padding-sm) data-[size=sm]:data-[variant=soft]:pt-(--space-16) data-[size=sm]:data-[variant=soft]:pb-(--card-padding-sm)',
  'data-[size=sm]:data-[variant=outline]:has-[>.c-card-footer:last-child,>form>.c-card-footer:last-child]:pb-3',
  'data-[size=sm]:data-[variant=outline]:[&>.c-card-footer]:pt-3 data-[size=sm]:data-[variant=outline]:[&>form>.c-card-footer]:pt-3',
  'data-[size=sm]:data-[variant=tile]:pb-(--card-padding-sm) data-[size=sm]:data-[variant=tile]:[&>:not(.c-card-media)]:px-(--card-padding-sm) data-[size=sm]:data-[variant=tile]:[&>:first-child:not(.c-card-media)]:pt-(--space-16)',
  // The boards' card head: the title at the body size and the heading weight, 20px a line, and its line under it 2px
  // below, a step over the caption size. Only this card's own head, so a default card inside keeps its own.
  'data-[size=sm]:[&>.c-card-header>.c-card-title]:text-sm data-[size=sm]:[&>.c-card-header>.c-card-title]:font-heading data-[size=sm]:[&>.c-card-header>.c-card-title]:leading-5',
  // Beside a mark (the night's summary's tile), the head's title and line sit in a column of their own: the same sizes.
  'data-[size=sm]:[&>.c-card-header>.c-card-mark_.c-card-title]:text-sm data-[size=sm]:[&>.c-card-header>.c-card-mark_.c-card-title]:font-heading data-[size=sm]:[&>.c-card-header>.c-card-mark_.c-card-title]:leading-5 data-[size=sm]:[&>.c-card-header>.c-card-mark_.c-card-description]:text-[length:calc(var(--text-caption)+1px)] data-[size=sm]:[&>.c-card-header>.c-card-mark_.c-card-description]:leading-4.5',
  'data-[size=sm]:[&>.c-card-header]:gap-y-0.5 data-[size=sm]:[&>.c-card-header>.c-card-description]:text-[length:calc(var(--text-caption)+1px)] data-[size=sm]:[&>.c-card-header>.c-card-description]:leading-[18px]',
  // `xs`: a figure's tile (People's boards): soft inside a card, 10px above and below and 14px on the sides; outlined
  // in a page's row of figures, 14px above and below and 16px on the sides; its parts 4px apart.
  'data-[size=xs]:[&>.c-card-header]:gap-y-0.5 data-[size=xs]:[&>.c-card-header>.c-card-title]:text-sm data-[size=xs]:[&>.c-card-header>.c-card-title]:font-heading data-[size=xs]:[&>.c-card-header>.c-card-title]:leading-5 data-[size=xs]:[&>.c-card-header>.c-card-description]:text-caption data-[size=xs]:[&>.c-card-header>.c-card-description]:leading-4',
  'data-[size=xs]:gap-1 data-[size=xs]:data-[variant=soft]:px-3.5 data-[size=xs]:data-[variant=soft]:py-2.5 data-[size=xs]:data-[variant=outline]:px-4 data-[size=xs]:data-[variant=outline]:py-3.5',
].join(' ')

// A card that is a link or a button, after Keyframery's interactive card: under the pointer it rises 2px (420ms,
// glide), a press gives a little (0.985, 280ms, bounce), and the keyboard's ring sits outside it.
const interactive = [
  '[&:is(a,button)]:cursor-pointer [&:is(a,button)]:no-underline [&:is(a,button)]:text-start [&:is(a,button)]:[font:inherit] [&:is(a,button)]:text-foreground',
  '[&:is(a,button)]:[transition:translate_calc(420ms*var(--motion-speed))_var(--ease-glide),scale_calc(280ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:transition-none',
  '[&:is(a,button)]:hover:[translate:0_-2px] [&:is(a,button)]:active:scale-[0.985]',
  '[&:is(a,button)]:outline-none [&:is(a,button)]:focus-visible:outline-2 [&:is(a,button)]:focus-visible:outline-offset-2 [&:is(a,button)]:focus-visible:outline-solid [&:is(a,button)]:focus-visible:outline-(--ring)',
].join(' ')

function Card({ variant = 'outline', size = 'default', emphasis = false, render, phone, className, ...props }: CardProps & { /** The card a row is about, its edge drawn in the ink at twice the width (B3's net to pay). */ emphasis?: boolean }) {
  return renderAs('div', render, {
    'data-slot': 'card',
    'data-variant': variant,
    'data-size': size,
    'data-emphasis': emphasis ? '' : undefined,
    'data-phone': phone,
    className: cn(
        'data-emphasis:border-2 data-emphasis:border-foreground',
        'c-card flex flex-col gap-(--space-24) min-w-0 text-foreground',
        // A form around the content and the footer is laid out as the card itself, so they keep the card's gap.
        '[&>form]:flex [&>form]:flex-col [&>form]:gap-[inherit] [&>form]:min-w-0',
        cardVariants[variant],
        small,
        'max-md:data-[phone=bare]:border-0 max-md:data-[phone=bare]:bg-transparent max-md:data-[phone=bare]:p-0 max-md:data-[phone=bare]:data-[size=sm]:data-[variant=outline]:p-0 max-md:data-[phone=bare]:shadow-none',
        enterCard,
        interactive,
        className,
      ),
    ...props,
  })
}

function CardMedia({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-media"
      className={cn('c-card-media overflow-hidden rounded-surface bg-popover [&_img]:block [&_img]:size-full [&_img]:object-cover', className)}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'c-card-header grid grid-cols-1 items-start gap-[var(--space-8)_var(--space-16)] [&>.eyebrow]:col-[1] [&>.eyebrow]:mb-1',
        // Beside the title while there is room; in a narrow card the action moves under it (CardAction) rather
        // than squeezing the title to a word per line.
        // Two columns only beside a CardAction, as shadcn's; without one the title has the whole width.
        'has-[>.c-card-action]:grid-cols-[1fr_auto] has-[>.c-card-action]:[container:card-header_/_inline-size]',
        enterCardHeader,
        className,
      )}
      {...props}
    />
  )
}

/**
 * The card's heading: an `h3`, so a page's cards stay headings for screen readers and agents (shadcn's is a `div`).
 * `render` makes it another element with the same look, like the page's one heading: `render={<h1 />}`.
 */
function CardTitle({ className, render, ...props }: ComponentProps<'h3'> & { render?: RenderProp }) {
  return renderAs('h3', render, {
    'data-slot': 'card-title',
    className: cn('c-card-title col-[1] text-subheading font-label leading-label [text-transform:var(--label-transform)] tracking-(--tracking-label)', enterCardTitle, className),
    ...props,
  })
}

/** A `div`, as shadcn's, so it can hold a list or a row of badges. */
function CardDescription({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-description"
      className={cn('c-card-description col-[1] text-sm leading-[1.5] text-muted-foreground', enterCardDescription, className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        'c-card-action col-[2] row-[1/span_2] justify-self-end',
        // In em, so a design with larger type moves it under the title sooner (20em: a name with a Follow button beside it
        // broke mid-word at 17). A lone icon control (any with only an aria-label) or badge stays beside it.
        '[@container_card-header_(max-width:20em)]:[&:not(:has(>[class*=c-button--size-icon]:only-child,>.c-badge:only-child,>[aria-label]:only-child))]:col-[1/-1] [@container_card-header_(max-width:20em)]:[&:not(:has(>[class*=c-button--size-icon]:only-child,>.c-badge:only-child,>[aria-label]:only-child))]:row-auto [@container_card-header_(max-width:20em)]:[&:not(:has(>[class*=c-button--size-icon]:only-child,>.c-badge:only-child,>[aria-label]:only-child))]:justify-self-start',
        enterCardAction,
        className,
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-content"
      className={cn(
        'text-sm leading-[1.5]',
        '[&_dl]:m-0 [&_dl]:grid [&_dl]:grid-cols-[auto_1fr] [&_dl]:gap-[var(--space-8)_var(--space-24)] [&_dl_dt]:text-muted-foreground [&_dl_dd]:m-0',
        enterCardContent,
        className,
      )}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn('c-card-footer flex flex-wrap items-center gap-(--space-16) mt-auto', enterCardFooter, className)}
      {...props}
    />
  )
}

export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardMedia,
  CardTitle,
}
export type { CardProps, CardSize, CardVariant }
