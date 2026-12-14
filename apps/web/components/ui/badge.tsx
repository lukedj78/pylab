import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { enterBadge } from '@/components/ui/enter'
import { NumberRoll } from '@/components/ui/number-roll'
import { renderAs, type RenderProp } from '@/lib/render'

type BadgeVariant = 'default' | 'outline' | 'ghost' | 'link' | 'secondary' | 'solid' | 'ink' | 'destructive' | 'success' | 'warning' | 'info' | 'violet' | 'tint' | 'surface' | 'dashed' | 'gradient' | 'gradient-outline' | 'series-1' | 'series-2' | 'series-3' | 'series-4' | 'series-5' | 'inverted' | 'card'
/** `xl`: a page's status, 40px high (36px on a phone), with a 30px disc at the start (an Avatar). */
type BadgeSize = 'sm' | 'default' | 'lg' | 'xl'
/**
 * `pill` (the design's pill corners, the default), `square`, with the design's small corners, for a tag or a status
 * code, or `round`, fully round ends in every design, for a status that heads a page or a note on a picture.
 */
type BadgeShape = 'pill' | 'square' | 'round'

type BadgeProps = ComponentProps<'span'> & {
  variant?: BadgeVariant
  size?: BadgeSize
  shape?: BadgeShape
  /** A number shown first, whose digits roll to a new value; screen readers read the number. */
  count?: number
  /** The badge is on its way out: it shrinks to nothing and closes its gap, so the badges after it slide in. */
  leaving?: boolean
  /** Renders the badge as this element instead of a `span`, like shadcn's: `render={<a href="/tags/type" />}`. */
  render?: RenderProp
  /** Long words wrap onto a second line inside the badge instead of spilling out of a narrow card (a board's card). */
  wrap?: boolean
}

const base = [
  'inline-flex items-center whitespace-nowrap font-label',
  '[&_svg]:flex-none',
  // A badge rendered as a link or a button: a hover tint over its own fill.
  '[&:is(a,button,[href])]:cursor-pointer [&:is(a,button,[href])]:no-underline [&:is(a,button,[href])]:hover:[background-image:linear-gradient(var(--accent),var(--accent))]',
].join(' ')

// The pill every badge but the labels wears: a 1px border, the design's label type and an icon the size of the text.
const pill = [
  'gap-1.5 rounded-pill border border-border bg-transparent px-2.5 py-[3px] text-muted-foreground',
  'text-caption leading-label tracking-(--tracking-label) [text-transform:var(--label-transform)] tabular-nums',
  // --icon-size too: the Icon reads it, so a kit Icon takes the size and a page rule can still change it.
  '[&_svg]:size-[1em] [&_svg]:[--icon-size:1em]',
  // A remove button at the end sits closer to the edge; a person's avatar at the start fills the badge's height.
  'has-[>button:last-child]:pe-1 has-[>.c-avatar:first-child]:py-0.5 has-[>.c-avatar:first-child]:ps-0.5 [&>.c-avatar]:[--avatar-size:var(--badge-avatar-size,20px)]',
  // A badge that is the face of a hidden checkbox (inside its label) shows the checkbox's focus.
  '[label:has(:focus-visible)>&]:outline-2 [label:has(:focus-visible)>&]:outline-offset-2 [label:has(:focus-visible)>&]:outline-(--ring)',
  // After Keyframery's: a new variant or tone fades to its colours (200ms), a new size glides to its padding.
  '[transition:background-color_calc(200ms*var(--motion-speed))_var(--ease-out),border-color_calc(200ms*var(--motion-speed))_var(--ease-out),color_calc(200ms*var(--motion-speed))_var(--ease-out),box-shadow_calc(200ms*var(--motion-speed))_var(--ease-out),padding_calc(260ms*var(--motion-speed))_var(--ease-glide),gap_calc(260ms*var(--motion-speed))_var(--ease-glide),font-size_calc(260ms*var(--motion-speed))_var(--ease-glide),width_calc(260ms*var(--motion-speed))_var(--ease-glide),margin_calc(260ms*var(--motion-speed))_var(--ease-glide),opacity_calc(160ms*var(--motion-speed))_var(--ease-out),scale_calc(160ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none!',
  // Leaving (after Keyframery's chip removal): to no width, no padding and a -8px end margin that closes a gap-2.
  '[interpolate-size:allow-keywords] data-leaving:w-0 data-leaving:-me-2 data-leaving:overflow-hidden data-leaving:border-0 data-leaving:px-0 data-leaving:opacity-0 data-leaving:scale-80',
  // An icon that arrives with a change (a check once picked) pops in on the bounce.
  '[&>svg]:[transition:scale_calc(320ms*var(--motion-speed))_var(--ease-bounce)] [&>svg]:starting:scale-0 motion-reduce:[&>svg]:transition-none!',
  enterBadge,
].join(' ')

// The labels (inverted, card) name an area or a control from its edge, as an agent's frame does: a fixed height,
// small corners, no border, the text's own case, size and tracking, and the design's icon size. They hold still: they
// appear and follow what they label, so they neither pop in nor fade between looks.
const labelShape = 'rounded-sm'

// shadcn's names first: `default` is filled in the main button's colours, `outline` the 1px edge, `ghost` the words
// alone, `link` words that underline on hover.
const filled = 'border-transparent bg-(--primary) text-(--primary-foreground)'

const variants: Record<BadgeVariant, string> = {
  default: filled,
  outline: '',
  ghost: 'border-transparent',
  link: 'border-transparent text-(--primary) underline-offset-4 [&:is(a,button,[href])]:hover:underline [&:is(a,button,[href])]:hover:[background-image:none]',
  // On a popup or a card, whose surface can be the same as the popover's (Paper), it takes a tint so it still reads as
  // a badge, as on People's boards. .c-dropdown-menu: the menu popup no longer carries .c-popup since its move to
  // Tailwind (21/11).
  secondary: 'border-transparent bg-popover text-muted-foreground [:is(.c-popup,.c-popover,.c-dropdown-menu,.c-select-content,.c-card)_&]:bg-accent',
  solid: 'border-transparent bg-selected text-selected-foreground',
  destructive: 'border-transparent bg-(--destructive-soft) text-(--destructive)',
  success: 'border-transparent bg-(--success-soft) text-(--success)',
  warning: 'border-transparent bg-(--warning-soft) text-(--warning)',
  info: 'border-transparent bg-(--info-soft) text-(--info)',
  violet: 'border-transparent bg-(--violet-soft) text-(--violet)',
  // The colours of the nearest `tint-*` (app/globals.css): its soft fill, its line as a 1px ring, its ink. Without one,
  // the page's ink on the accent tint.
  tint: 'border-transparent bg-(--tint-soft,var(--accent)) text-(--tint,var(--foreground)) shadow-[inset_0_0_0_1px_var(--tint-line,var(--halo))]',
  // A note standing on a picture: the card's fill in a halo ring, muted words, the icon in the tint's colour.
  // 32px high at a step over the caption size, and it wraps (centred) rather than spill off a narrow picture.
  surface: [
    'min-h-8 max-w-full gap-2 border-transparent bg-(--card) px-3 py-1.5 text-[length:calc(var(--text-caption)+1px)] leading-[18px] font-regular text-muted-foreground whitespace-normal text-center shadow-[0_0_0_1px_var(--halo)]',
    '[&>[data-slot=icon]]:size-3.5 [&>[data-slot=icon]]:[--icon-size:14px] [&>[data-slot=icon]]:text-(--tint,var(--icon)) [&_b]:font-label [&_b]:text-foreground max-sm:text-caption max-sm:leading-4',
  ].join(' '),
  // The kit's earlier name for `default`, kept so code written for it still works.
  ink: filled,
  // A label that marks what isn't real or final: sample data, a draft.
  dashed: 'border-dashed',
  // A launch or a new season: the accent running into the checked colour, kept within the accent so its text keeps
  // 4.5:1 in every design; drawn from the border box, or it repeats under the transparent border. As an outline, the
  // gradient shows only as a 2px frame round the canvas colour.
  gradient: 'border-transparent [background:linear-gradient(to_right,var(--brand),color-mix(in_srgb,var(--brand)_70%,var(--checked)))_border-box] text-brand-foreground',
  'gradient-outline': 'border-2 border-transparent [background:linear-gradient(var(--background),var(--background))_padding-box,linear-gradient(to_right,var(--brand),color-mix(in_srgb,var(--brand)_70%,var(--checked)))_border-box] text-foreground',
  // A kind among several (a shift type, a project): a tint of the chart series colour, the text in the page's ink so it
  // reads in every design, the dot in the series colour. The kind is written: the tint is never the only cue.
  'series-1': 'border-transparent bg-[color-mix(in_srgb,var(--chart-1)_16%,transparent)] text-foreground [&_[data-slot=badge-dot]]:bg-(--chart-1)',
  'series-2': 'border-transparent bg-[color-mix(in_srgb,var(--chart-2)_16%,transparent)] text-foreground [&_[data-slot=badge-dot]]:bg-(--chart-2)',
  'series-3': 'border-transparent bg-[color-mix(in_srgb,var(--chart-3)_16%,transparent)] text-foreground [&_[data-slot=badge-dot]]:bg-(--chart-3)',
  'series-4': 'border-transparent bg-[color-mix(in_srgb,var(--chart-4)_16%,transparent)] text-foreground [&_[data-slot=badge-dot]]:bg-(--chart-4)',
  'series-5': 'border-transparent bg-[color-mix(in_srgb,var(--chart-5)_16%,transparent)] text-foreground [&_[data-slot=badge-dot]]:bg-(--chart-5)',
  // The page's colours swapped: the strongest label, for what an agent is doing right now.
  inverted: 'bg-foreground text-background',
  // The card's fill in a 1px ring drawn outside the box (a shadow, not a border), so it keeps the inverted label's size;
  // on a frame's edge the fill hides the line behind it.
  card: 'bg-(--card) text-foreground shadow-[0_0_0_1px_var(--border)]',
}

const labelVariants: ReadonlySet<BadgeVariant> = new Set(['inverted', 'card'])

// lg repeats the leading: cn drops it after a text size.
const sizes: Record<BadgeSize, string> = {
  sm: 'gap-1 px-2 py-px',
  default: '',
  lg: 'gap-2 px-3.5 py-[5px] text-sm leading-label',
  // The disc sits 5px from the start; a Separator between the code and the words is a 16px rule in the tint's line.
  xl: [
    'h-10 gap-2.5 py-0 ps-[5px] pe-4 text-[length:calc(var(--text-sm)+1px)] font-heading leading-label [--badge-avatar-size:30px] [&_svg]:size-4 [&_svg]:[--icon-size:16px]',
    'has-[>.c-avatar:first-child]:py-0 has-[>.c-avatar:first-child]:ps-[5px]',
    '[&>[data-slot=separator]]:h-4 [&>[data-slot=separator]]:self-center [&>[data-slot=separator]]:[--separator-color:var(--tint-line,var(--halo))]',
    'max-sm:h-9 max-sm:gap-2 max-sm:pe-3.5 max-sm:text-sm max-sm:[--badge-avatar-size:26px]',
  ].join(' '),
}

// The labels' heights: 20px (a control's label, beside it), 24px (an area's), 28px.
const labelSizes: Record<BadgeSize, string> = {
  sm: 'h-5 gap-1 px-1.5',
  default: 'h-6 gap-1.5 px-2',
  lg: 'h-7 gap-2 px-2.5',
  xl: 'h-10 gap-2.5 px-3',
}

/** The badge's classes, for an element the Badge can't wrap (a ui-sdk Button, a trigger). */
function badgeClass({
  variant = 'default',
  size = 'default',
  shape = 'pill',
  className,
}: { variant?: BadgeVariant; size?: BadgeSize; shape?: BadgeShape; className?: string } = {}) {
  const isLabel = labelVariants.has(variant)
  return cn('c-badge', base, isLabel ? labelShape : pill, variants[variant], isLabel ? labelSizes[size] : sizes[size], shape === 'square' && labelShape, shape === 'round' && 'rounded-full', className)
}

/**
 * shadcn's name for the badge's classes: `badgeVariants({ variant: 'secondary' })` on a link or a router's Link.
 * Takes `class` too, as a cva does.
 */
function badgeVariants({
  class: extra,
  className,
  ...options
}: { variant?: BadgeVariant; size?: BadgeSize; shape?: BadgeShape; class?: string; className?: string } = {}) {
  return badgeClass({ ...options, className: cn(extra, className) })
}

function Badge({ variant = 'default', size = 'default', shape = 'pill', leaving, count, render, wrap, className, children, ...props }: BadgeProps) {
  return renderAs('span', render, {
    'data-slot': 'badge',
    'data-variant': variant,
    'data-size': size,
    'data-shape': shape,
    'data-leaving': leaving || undefined,
    'data-wrap': wrap || undefined,
    className: badgeClass({ variant, size, shape, className: wrap ? cn('h-auto max-w-full whitespace-normal py-0.5 text-start', className) : className }),
    ...props,
    children: count === undefined ? children : (
      <>
        <NumberRoll value={count} />
        {children}
      </>
    ),
  })
}

/**
 * A status dot in the badge's colour. Give it a `key` that changes with the status: each new one sends a single ring
 * out (800ms), after Keyframery's, so a change is seen without a light that never stops.
 */
function BadgeDot({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      data-slot="badge-dot"
      aria-hidden="true"
      className={cn(
        'relative size-1.5 flex-none rounded-full bg-current',
        'after:absolute after:inset-0 after:rounded-[inherit] after:bg-current after:opacity-0 after:content-[""] after:animate-[kit-ping_calc(800ms*var(--motion-speed))_var(--ease-out)] motion-reduce:after:animate-none!',
        className,
      )}
      {...props}
    />
  )
}

export { Badge, BadgeDot, badgeClass, badgeVariants }
export type { BadgeProps, BadgeShape, BadgeSize, BadgeVariant }
