import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { renderAs, type RenderProp } from '@/lib/render'
import { enterEmptyContent, enterEmptyDescription, enterEmptyMedia, enterEmptyTitle } from '@/components/ui/enter'

type PartProps = ComponentProps<'div'> & {
  /** Another element in place of the div, as an element or a function of its props: `render={<h3 />}` for a heading. */
  render?: RenderProp
}

/** One of the empty state's parts, drawn by the part's own function below. As shadcn's, each is a div. */
function part(name: string, classes: string, enter: string | undefined, { className, render, ...props }: PartProps) {
  return renderAs('div', render, { 'data-slot': `empty-${name}`, className: cn(classes, enter, className), ...props })
}

/** An empty state: what's missing, why, and what to do next. */
/**
 * `size="sm"`: inside a card of a product screen (People's boards): its parts 8px apart, a 14px title, a caption-size
 * line up to 380px, the steps 4px under it.
 */
function Empty({ size = 'default', className, ...props }: ComponentProps<'div'> & { size?: 'default' | 'sm' }) {
  return (
    <div
      data-slot="empty"
      data-size={size}
      className={cn(
        'flex min-w-0 flex-1 flex-col items-center justify-center gap-6 rounded-surface px-6 py-12 text-center text-balance',
        'data-[size=sm]:gap-3 data-[size=sm]:pt-6 data-[size=sm]:pb-8 data-[size=sm]:[&_[data-slot=empty-header]]:max-w-[380px] data-[size=sm]:[&_[data-slot=empty-title]]:text-sm data-[size=sm]:[&_[data-slot=empty-title]]:font-heading',
        'data-[size=sm]:[&_[data-slot=empty-description]]:text-caption data-[size=sm]:[&_[data-slot=empty-description]]:leading-4 data-[size=sm]:[&_[data-slot=empty-icon]]:mb-1',
        className,
      )}
      {...props}
    />
  )
}

function EmptyHeader(props: PartProps) {
  return part('header', 'flex max-w-[24rem] flex-col items-center gap-2', undefined, props)
}
/** The title; give it `render={<h3 />}` (or the level that fits the page) to make it a heading. */
function EmptyTitle(props: PartProps) {
  return part('title', 'm-0 text-subheading font-label tracking-(--tracking-label) [text-transform:var(--label-transform)]', enterEmptyTitle, props)
}
function EmptyDescription(props: PartProps) {
  return part('description', 'm-0 text-sm leading-body text-muted-foreground [&_a]:text-(--link)', enterEmptyDescription, props)
}
function EmptyContent(props: PartProps) {
  return part('content', 'flex w-full max-w-[24rem] flex-col items-center gap-4 text-sm', enterEmptyContent, props)
}

// --icon-size too: the Icon reads it, so a kit Icon takes the size.
const media = [
  'mb-2 flex items-center justify-center',
  'data-[variant=icon]:size-11 data-[variant=icon]:rounded-[var(--radius-sm)] data-[variant=icon]:bg-(--brand-soft) data-[variant=icon]:text-foreground data-[variant=icon]:[&_svg]:size-[22px] data-[variant=icon]:[&_svg]:[--icon-size:22px]',
].join(' ')

/** An icon, image or avatar above the title; `variant="icon"` frames an icon. */
function EmptyMedia({
  variant = 'default',
  className,
  ...props
}: ComponentProps<'div'> & { variant?: 'default' | 'icon' }) {
  return (
    <div
      data-slot="empty-icon"
      data-variant={variant}
      aria-hidden={variant === 'icon' ? true : undefined}
      className={cn(media, enterEmptyMedia, className)}
      {...props}
    />
  )
}

export { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle }
