'use client'

import {
  Avatar as AvatarPrimitive,
  AvatarFallback as AvatarFallbackPrimitive,
  AvatarImage as AvatarImagePrimitive,
} from '@ui-sdk/react/avatar'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { usePageSettled } from '@/components/ui/use-settled'

// The disc. A touch of the text colour over the raised surface, so the initials' disc shows on a card of the same
// surface (white on white in a light design). After Keyframery's, it moves (in a group) on the glide curve and,
// as a button or link, gives a little under a press.
const disc = [
  'relative inline-flex size-(--avatar-size) flex-none items-center justify-center rounded-full border border-halo align-middle select-none [--avatar-size:var(--control-height)]',
  'bg-[color-mix(in_srgb,var(--foreground)_8%,var(--popover))] text-foreground text-sm',
  // A new size (a group switched to large) grows on the same glide instead of jumping.
  '[transition:translate_calc(460ms*var(--motion-speed))_var(--ease-glide),scale_calc(220ms*var(--motion-speed))_var(--ease-bounce),width_calc(460ms*var(--motion-speed))_var(--ease-glide),height_calc(460ms*var(--motion-speed))_var(--ease-glide),font-size_calc(460ms*var(--motion-speed))_var(--ease-glide),box-shadow_calc(150ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none! [&:is(button,a)]:active:scale-[0.92]',
].join(' ')
const initials = 'font-label leading-none tracking-[0.01em] tabular-nums'

/**
 * shadcn's three: `sm` (24px) for a person beside a line of text (an owner in a list, a schedule or a select),
 * `default` (32px), `lg` (40px) for the mark beside a card's title. The kit adds `2xs` (20px) for one named in a dense
 * table's cell, `row` (28px) for an agent's mark at the start of a list's row and a dense table's own person,
 * `control` (the design's control height) for one standing beside a button or a field, and `xl` (56px) for a profile.
 */
type AvatarSize = '2xs' | 'sm' | 'row' | 'default' | 'lg' | 'control' | 'xl'
/** `circle`, or `square` with the design's small radius, for an organization or a space. */
type AvatarShape = 'circle' | 'square'

/**
 * The disc's colours when it shows an icon or initials: `accent` (the accent's tint, an icon in the accent) for a
 * place or a team, `danger` (filled red) for what went wrong, `tint` (filled with the nearest `tint-*` colour, the
 * icon in the colour written on it) for a status, `surface` (the card's fill, a halo ring and a soft shadow) for a
 * device or a place drawn on a picture, `ghost` (no fill, a ring in the tint's line, the icon or initials in Ash, still 4.5:1) for one out of reach,
 * `muted` (the accent's quiet fill, no ring) for an agent's mark on a list.
 */
type AvatarTone = 'default' | 'accent' | 'danger' | 'tint' | 'surface' | 'ghost' | 'muted'

type AvatarProps = Omit<ComponentProps<typeof AvatarPrimitive>, 'className'> & {
  size?: AvatarSize
  shape?: AvatarShape
  tone?: AvatarTone
  /** A 2px ring in the focus colour, 2px out: the person picked in a list of them. */
  selected?: boolean
  /**
   * A seal standing on a picture: a ring of the card's colour (9% of the disc), a hairline in the tint's line outside
   * it and a soft shadow under it, all in proportion to the disc.
   */
  raised?: boolean
  className?: string
}

function Avatar({ size = 'default', shape = 'circle', tone = 'default', selected, raised, className, ...props }: AvatarProps) {
  return (
    <AvatarPrimitive
      data-size={size}
      data-shape={shape}
      data-tone={tone === 'default' ? undefined : tone}
      data-selected={selected || undefined}
      data-raised={raised || undefined}
      className={cn(
        'c-avatar',
        disc,
        'data-[size=2xs]:text-[length:calc(var(--text-caption)*0.75)] data-[size=2xs]:[--avatar-size:20px] data-[size=sm]:text-[length:calc(var(--text-caption)*0.85)] data-[size=sm]:[--avatar-size:24px] data-[size=row]:text-caption data-[size=row]:[--avatar-size:28px] data-[size=default]:text-caption data-[size=default]:[--avatar-size:32px] data-[size=lg]:text-sm data-[size=lg]:[--avatar-size:40px] data-[size=xl]:text-subheading data-[size=xl]:[--avatar-size:var(--space-56)] data-[shape=square]:rounded-[var(--radius-sm)]',
        'data-[tone=accent]:bg-(--brand-soft) data-[tone=accent]:text-(--brand) data-[tone=danger]:border-transparent data-[tone=danger]:bg-(--destructive) data-[tone=danger]:text-(--destructive-foreground)',
        'data-[tone=tint]:border-transparent data-[tone=tint]:bg-(--tint-fill,var(--foreground)) data-[tone=tint]:text-(--tint-fill-foreground,var(--background))',
        'data-[tone=surface]:border-transparent data-[tone=surface]:bg-(--card) data-[tone=surface]:text-foreground data-[tone=surface]:shadow-[0_0_0_1px_var(--halo),0_10px_28px_-10px_color-mix(in_srgb,var(--foreground)_18%,transparent)]',
        'data-[tone=muted]:border-transparent data-[tone=muted]:bg-accent data-[tone=muted]:text-foreground',
        'data-[tone=ghost]:border-transparent data-[tone=ghost]:bg-transparent data-[tone=ghost]:text-muted-foreground data-[tone=ghost]:shadow-[inset_0_0_0_1.5px_var(--tint-line,var(--halo))]',
        'data-raised:shadow-[0_0_0_calc(var(--avatar-size)*0.086)_var(--card),0_0_0_calc(var(--avatar-size)*0.086+1px)_var(--tint-line,var(--halo)),0_calc(var(--avatar-size)*0.143)_calc(var(--avatar-size)*0.314)_calc(var(--avatar-size)*-0.086)_color-mix(in_srgb,var(--foreground)_28%,transparent)]',
        'data-selected:outline-2 data-selected:outline-offset-2 data-selected:outline-(--ring)',
        className,
      )}
      {...props}
    />
  )
}

type AvatarImageProps = Omit<
  ComponentProps<typeof AvatarImagePrimitive>,
  'className'
> & { className?: string }

function AvatarImage({ className, ...props }: AvatarImageProps) {
  return (
    <AvatarImagePrimitive
      className={cn(
        // The root doesn't clip (an AvatarBadge sits over its edge): its parts take its corners.
        'absolute inset-0 size-full rounded-[inherit] object-cover',
        // After Keyframery's: the photo comes into focus as it loads, from 1.25× out of a 10px blur.
        '[transition:opacity_calc(420ms*var(--motion-speed))_var(--ease-out),filter_calc(560ms*var(--motion-speed))_var(--ease-out),scale_calc(680ms*var(--motion-speed))_var(--ease-glide)]',
        'starting:scale-125 starting:opacity-0 starting:blur-[10px] not-data-[loading-status=loaded]:scale-125 not-data-[loading-status=loaded]:blur-[10px] motion-reduce:transition-none!',
        className,
      )}
      {...props}
    />
  )
}

type AvatarFallbackProps = Omit<
  ComponentProps<typeof AvatarFallbackPrimitive>,
  'className'
> & { className?: string }

function AvatarFallback({ className, ...props }: AvatarFallbackProps) {
  return (
    <AvatarFallbackPrimitive
      className={cn('inline-flex size-full items-center justify-center overflow-hidden rounded-[inherit]', initials, className)}
      {...props}
    />
  )
}

type AvatarBadgeTone = 'default' | 'accent' | 'success' | 'warning' | 'danger'
type AvatarBadgeProps = ComponentProps<'span'> & {
  /** The badge's color: `success` for online, `warning` for away, `danger` for busy. */
  tone?: AvatarBadgeTone
  /** The corner it sits on. */
  position?: 'bottom-end' | 'top-end'
}

/**
 * A dot, a count or an icon on the avatar's corner, as in shadcn: a status
 * (online, away) or a number. Say it in the avatar's name too ("Mara Lind,
 * online"), since a dot alone tells a screen reader nothing.
 */
function AvatarBadge({ tone = 'default', position = 'bottom-end', className, ...props }: AvatarBadgeProps) {
  const added = usePageSettled()
  return (
    <span
      data-slot="avatar-badge"
      data-added={added ? '' : undefined}
      data-tone={tone}
      data-position={position}
      className={cn(
        'absolute end-0 bottom-0 z-1 inline-flex h-(--avatar-badge-size) min-w-(--avatar-badge-size) items-center justify-center rounded-pill select-none',
        'bg-(--avatar-badge-bg) text-(--avatar-badge-fg) shadow-[0_0_0_2px_var(--background)] text-caption font-label leading-none tabular-nums',
        '[--avatar-badge-bg:var(--primary)] [--avatar-badge-fg:var(--primary-foreground)] [--avatar-badge-size:12px]',
        // A count or a word gets room around it; a dot or a lone icon stays round.
        'not-empty:not-has-[>svg:only-child]:px-1 [&_svg]:size-[calc(var(--avatar-badge-size)-4px)] data-[position=top-end]:top-0 data-[position=top-end]:bottom-auto',
        'data-[tone=accent]:[--avatar-badge-bg:var(--brand)] data-[tone=accent]:[--avatar-badge-fg:var(--brand-foreground)] data-[tone=success]:[--avatar-badge-bg:var(--success)] data-[tone=success]:[--avatar-badge-fg:var(--success-foreground)]',
        'data-[tone=warning]:[--avatar-badge-bg:var(--warning)] data-[tone=warning]:[--avatar-badge-fg:var(--warning-foreground)] data-[tone=danger]:[--avatar-badge-bg:var(--destructive)] data-[tone=danger]:[--avatar-badge-fg:var(--destructive-foreground)]',
        // A square's corner sits on its edge, so its badge moves out onto it.
        'in-data-[shape=square]:not-data-[position=top-end]:[translate:30%_30%] in-data-[shape=square]:data-[position=top-end]:[translate:30%_-30%]',
        'in-data-[size=sm]:[--avatar-badge-size:6px] in-data-[size=sm]:[&_svg]:hidden in-data-[size=default]:[--avatar-badge-size:8px] in-data-[size=default]:[&_svg]:hidden in-data-[size=xl]:[--avatar-badge-size:16px]',
        // A new status fades to its colour; a badge that arrives after load (a first notification) pops in on the
        // bounce, as the kit's other small marks do. One that comes with the page is simply there.
        '[transition:background-color_calc(200ms*var(--motion-speed))_var(--ease-out),color_calc(200ms*var(--motion-speed))_var(--ease-out),scale_calc(320ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:transition-none!',
        'data-added:starting:scale-0',
        className,
      )}
      {...props}
    />
  )
}

/**
 * What the stack does under the pointer or the keyboard: `lift` (the avatar rises over the others, with the popup's
 * shadow), `spread` (the others make room on either side) or both, the default.
 */
type AvatarGroupHover = 'both' | 'lift' | 'spread'

function AvatarGroup({ hover = 'both', className, ...props }: ComponentProps<'div'> & { hover?: AvatarGroupHover }) {
  return (
    <div
      role="group"
      data-slot="avatar-group"
      data-hover={hover}
      className={cn(
        'inline-flex items-center',
        // Avatars overlap by 22% and wear a ring of the canvas, also when each is wrapped in a trigger (a tooltip's, a link).
        '[&>:is(.c-avatar,:has(>.c-avatar))+:is(.c-avatar,:has(>.c-avatar))]:ms-[calc(var(--avatar-size,var(--control-height))*-0.22)]',
        '[&>.c-avatar:not(:focus-visible)]:outline-2 [&>.c-avatar:not(:focus-visible)]:outline-(--background) [&>*>.c-avatar]:outline-2 [&>*>.c-avatar]:outline-(--background)',
        // After Keyframery's: the avatar under the pointer (or the focused one) lifts and the others make room on either side.
        '[&>*:is(:hover,:focus-visible)]:z-10 not-data-[hover=spread]:[&>*:is(:hover,:focus-visible)]:-translate-y-1',
        'data-[hover=lift]:[&>.c-avatar:is(:hover,:focus-visible)]:shadow-popup data-[hover=lift]:[&>:is(:hover,:focus-visible)>.c-avatar]:shadow-popup',
        'not-data-[hover=lift]:[&>*:is(:hover,:focus-visible)~*]:translate-x-1.5 not-data-[hover=lift]:[&>*:has(~*:is(:hover,:focus-visible))]:-translate-x-1.5',
        'rtl:not-data-[hover=lift]:[&>*:is(:hover,:focus-visible)~*]:-translate-x-1.5 rtl:not-data-[hover=lift]:[&>*:has(~*:is(:hover,:focus-visible))]:translate-x-1.5',
        className,
      )}
      {...props}
    />
  )
}

function AvatarGroupCount({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="avatar-group-count"
      className={cn('c-avatar', disc, 'text-muted-foreground text-caption', initials, className)}
      {...props}
    />
  )
}

export { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarGroupCount, AvatarImage }
export type { AvatarBadgeProps, AvatarBadgeTone, AvatarGroupHover, AvatarProps, AvatarShape, AvatarSize, AvatarTone }
