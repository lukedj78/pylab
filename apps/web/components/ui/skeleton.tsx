'use client'

import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { usePageSettled } from '@/components/ui/use-settled'

type SkeletonShape = 'block' | 'line' | 'circle' | 'pill' | 'field' | 'flush' | 'bubble-start' | 'bubble-end' | 'box' | 'tile'

type SkeletonProps = ComponentProps<'div'> & { shape?: SkeletonShape }

const shapes: Record<SkeletonShape, string> = {
  block: 'rounded-surface',
  line: 'h-[1em] rounded-(--radius-sm)',
  circle: 'aspect-square rounded-[50%]',
  pill: 'h-(--control-height) rounded-pill',
  // A text field or select: the control's height and the input radius.
  field: 'h-(--control-height) rounded-input',
  // Square corners, for a placeholder filling a frame that already clips it (a card's media, a cover).
  flush: 'rounded-none',
  // A checkbox or a small mark (the design's small radius), and an icon's tile or a strip in a row (its medium radius).
  box: 'rounded-sm',
  tile: 'rounded-md',
  // A chat bubble, with the top corner on its own side squared off: start for what comes in, end for what goes out.
  'bubble-start': 'rounded-surface rounded-ss-none',
  'bubble-end': 'rounded-surface rounded-se-none',
}

function Skeleton({ shape = 'block', className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        // A tint of the text colour, not a surface, so it shows on the page and on a card alike. Where a theme
        // outlines its tracks (Charlie: black surfaces, white edges) it takes a faint tint of that edge too.
        '[background:linear-gradient(90deg,transparent_0%,color-mix(in_srgb,var(--background)_70%,transparent)_50%,transparent_100%)_0_0/200%_100%_no-repeat,linear-gradient(color-mix(in_srgb,var(--track-border)_16%,transparent),color-mix(in_srgb,var(--track-border)_16%,transparent)),color-mix(in_srgb,var(--foreground)_16%,transparent)]',
        // After Keyframery's: a band sweeps across and rests (it crosses in 62% of the 1.8s, on the out curve), lighter
        // than the placeholder in a light design (the page's background), and a dimmer sweep in a dark one. No light-dark() here: the CSS compiler rewrites it into two stray values and the whole background drops, which left the placeholders invisible.
        'animate-[kit-skeleton-shimmer_calc(1800ms*var(--motion-speed))_var(--ease-out)_infinite]',
        'motion-reduce:animate-none! motion-reduce:[background:linear-gradient(color-mix(in_srgb,var(--track-border)_16%,transparent),color-mix(in_srgb,var(--track-border)_16%,transparent)),color-mix(in_srgb,var(--foreground)_16%,transparent)]',
        shapes[shape],
        className,
      )}
      {...props}
    />
  )
}

/**
 * The real content, once loading ends (after Keyframery's): each piece rises 8px out of a 4px blur, 420ms on the glide
 * curve, 40ms after the one before. It adds no box of its own. Content that comes with the page stays still.
 */
function SkeletonReveal({ className, ...props }: ComponentProps<'div'>) {
  const settled = usePageSettled()
  return (
    <div
      data-slot="skeleton-reveal"
      className={cn(
        'contents',
        settled &&
          '[&>*]:animate-[kit-cascade-in_calc(420ms*var(--motion-speed))_var(--ease-glide)_backwards] [&>*]:[animation-delay:calc((min(sibling-index(),10)-1)*40ms*var(--motion-speed))] motion-reduce:[&>*]:animate-none!',
        className,
      )}
      {...props}
    />
  )
}

export { Skeleton, SkeletonReveal }
export type { SkeletonProps, SkeletonShape }
