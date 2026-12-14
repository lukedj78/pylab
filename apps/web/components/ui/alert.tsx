import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { enterAlertAction, enterAlertDescription, enterAlertTitle } from '@/components/ui/enter'

// After Keyframery's: the alert settles down into place (12px, from 0.96, out of a 6px blur, 520ms on the glide curve);
// its icon (an svg child) pops in from 0.4 (460ms, bounce, 70ms in) while its strokes draw themselves (620ms on the
// out curve, 170ms in).
const alertIn = 'animate-[kit-drop-in_calc(520ms*var(--motion-speed))_var(--ease-glide)_backwards] motion-reduce:animate-none!'
const alertIcon = [
  '[&>svg]:[--kit-pop-from:0.4] [&>svg]:animate-[kit-pop_calc(460ms*var(--motion-speed))_var(--ease-bounce)_calc(70ms*var(--motion-speed))_backwards] motion-reduce:[&>svg]:animate-none!',
  '[&>svg_:is(path,line,circle,polyline,rect)]:animate-[kit-stroke-draw_calc(620ms*var(--motion-speed))_var(--ease-out)_calc(170ms*var(--motion-speed))_backwards] motion-reduce:[&>svg_*]:animate-none!',
].join(' ')

// The grid: an icon (an svg child) in a first column over two rows, the text beside it.
const alertGrid = [
  'grid w-full grid-cols-1 gap-x-4 gap-y-1 rounded-surface border border-halo bg-(--card) p-6 text-foreground',
  // The icon's size is also set as --icon-size, which the Icon reads, so a kit Icon takes it too.
  'has-[>svg]:grid-cols-[auto_1fr] [&>svg]:row-[1/span_2] [&>svg]:mt-px [&>svg]:size-5 [&>svg]:[--icon-size:20px] [&>svg]:text-(--alert-icon,var(--alert-ink)) [&>svg~*]:col-[2]',
  // size="sm": the note inside a card of People's screens: 10px × 12px round it, the caption size, a 16px icon.
  'data-[size=sm]:gap-x-3 data-[size=sm]:px-3 data-[size=sm]:py-2.5 data-[size=sm]:[&>svg]:size-4 data-[size=sm]:[&>svg]:[--icon-size:16px]',
  'data-[size=sm]:[&_.c-alert-description]:text-caption data-[size=sm]:[&_.c-alert-description]:leading-4 data-[size=sm]:[&_.c-alert-description]:max-w-none data-[size=sm]:[&_.c-alert-description]:text-foreground',
].join(' ')

// The tone, as four colours every appearance reads: its ink (the icon, or the words of a toned alert), its tint (the
// soft fill), its fill and the colour written on that fill. .tone-danger (added by the component) turns --halo red, so
// the border follows; success and warning set it here.
const alertTone = [
  '[--alert-ink:var(--brand)] [--alert-tint:var(--brand-soft)] [--alert-fill:var(--brand)] [--alert-on-fill:var(--brand-foreground)]',
  'data-[variant=destructive]:[--alert-ink:var(--destructive)] data-[variant=destructive]:[--alert-tint:var(--destructive-soft)] data-[variant=destructive]:[--alert-fill:var(--destructive)] data-[variant=destructive]:[--alert-on-fill:var(--destructive-foreground)]',
  'data-[variant=success]:not-data-[appearance=soft]:[--halo:var(--success)] data-[variant=success]:[--alert-ink:var(--success)] data-[variant=success]:[--alert-tint:var(--success-soft)] data-[variant=success]:[--alert-fill:var(--success)] data-[variant=success]:[--alert-on-fill:var(--success-foreground)]',
  'data-[variant=warning]:not-data-[appearance=soft]:[--halo:var(--warning)] data-[variant=warning]:[--alert-ink:var(--warning)] data-[variant=warning]:[--alert-tint:var(--warning-soft)] data-[variant=warning]:[--alert-fill:var(--warning)] data-[variant=warning]:[--alert-on-fill:var(--warning-foreground)]',
  // primary: the selection's pair when tinted, the primary button's when filled.
  'data-[variant=primary]:[--alert-ink:var(--selected-foreground)] data-[variant=primary]:[--alert-tint:var(--selected)] data-[variant=primary]:[--alert-fill:var(--primary)] data-[variant=primary]:[--alert-on-fill:var(--primary-foreground)]',
].join(' ')

// appearance="soft": the tone's tint fills the alert, with no border; the icon keeps the tone's colour.
// appearance="outline-tone": the border, the title and the icon take the tone; the description a softened mix of it.
// appearance="soft-tone": the tint with no border, and every word and the icon in the tone's colour.
// appearance="soft-headline": the tint with no border, the title and the icon in the tone's colour, the description in
// the ink (a page's error over its content, People's control room).
// appearance="soft-note": the tint with no border, the title in the ink and the description and icon in the tone's
// colour, as a note inside a card (People's night summary).
// appearance="solid": the tone fills the alert, everything inside in the colour written on it; buttons too, as they
// read the swapped text and canvas colours.
const alertAppearance = [
  'data-[appearance=soft]:border-transparent data-[appearance=soft]:bg-(--alert-tint)',
  'data-[appearance=outline-tone]:[--halo:var(--alert-ink)] data-[appearance=outline-tone]:text-(--alert-ink) data-[appearance=outline-tone]:[--alert-icon:currentColor] data-[appearance=outline-tone]:[--muted-foreground:color-mix(in_oklab,var(--alert-ink)_80%,var(--background))]',
  'data-[appearance=soft-tone]:border-transparent data-[appearance=soft-tone]:bg-(--alert-tint) data-[appearance=soft-tone]:text-(--alert-ink) data-[appearance=soft-tone]:[--alert-icon:currentColor] data-[appearance=soft-tone]:[--muted-foreground:var(--alert-ink)]',
  'data-[appearance=soft-headline]:border-transparent data-[appearance=soft-headline]:bg-(--alert-tint) data-[appearance=soft-headline]:[--alert-icon:var(--alert-ink)] data-[appearance=soft-headline]:[&>[data-slot=alert-title]]:text-(--alert-ink) data-[appearance=soft-headline]:[&_.c-alert-description]:text-foreground',
  'data-[appearance=soft-note]:border-transparent data-[appearance=soft-note]:bg-(--alert-tint) data-[appearance=soft-note]:[--alert-icon:var(--alert-ink)] data-[appearance=soft-note]:[&_.c-alert-description]:text-(--alert-ink)!',
  'data-[appearance=solid]:border-transparent data-[appearance=solid]:bg-(--alert-fill) data-[appearance=solid]:text-(--alert-on-fill) data-[appearance=solid]:[--alert-icon:currentColor] data-[appearance=solid]:[--muted-foreground:var(--alert-on-fill)]',
  'data-[appearance=solid]:[--foreground:var(--alert-on-fill)] data-[appearance=solid]:[--background:var(--alert-fill)]',
].join(' ')

// An action takes a last column, beside the title (and the description, when there is one).
const alertAction = [
  'has-[>.c-alert-action]:grid-cols-[1fr_auto] has-[>.c-alert-action]:has-[>svg]:grid-cols-[auto_1fr_auto] has-[>.c-alert-action]:@container/alert',
  '[&>.c-alert-action]:flex [&>.c-alert-action]:flex-wrap [&>.c-alert-action]:items-center [&>.c-alert-action]:gap-2 [&>.c-alert-action]:col-[-2/-1] [&>.c-alert-action]:row-[1] [&>.c-alert-action]:self-center',
  'has-[>.c-alert-description]:[&>.c-alert-action]:row-[1/span_2]',
  // The words keep the first column when the action moves under them, so the title and the description never share a
  // row (an icon or a picture puts them in the second).
  '[&>:is(.c-alert-title,.c-alert-description):not(svg~*):not(.c-alert-media~*)]:col-[1]',
  // placement="below": the buttons under the text, from where the words start (an error's Try again).
  '[&>.c-alert-action[data-placement=below]]:col-[1/-1]! has-[>svg]:[&>.c-alert-action[data-placement=below]]:col-[2/-1]! [&>.c-alert-action[data-placement=below]]:row-auto! [&>.c-alert-action[data-placement=below]]:justify-self-start! [&>.c-alert-action[data-placement=below]]:mt-2',
  // A dismiss on its own sits in the top corner, as a close button does.
  '[&>.c-alert-action:has(>[class*=c-button--size-icon]:only-child)]:self-start',
  // In a narrow alert (under 28em, about 390px) the action moves under the text rather than squeezing the title to a
  // word a line; an icon-only dismiss stays in its corner. Past an icon it starts in the text's column.
  '[@container_alert_(max-width:28em)]:[&>.c-alert-action:not(:has(>[class*=c-button--size-icon]:only-child))]:col-[1/-1] [@container_alert_(max-width:28em)]:has-[>svg]:[&>.c-alert-action:not(:has(>[class*=c-button--size-icon]:only-child))]:col-[2/-1] [@container_alert_(max-width:28em)]:[&>.c-alert-action:not(:has(>[class*=c-button--size-icon]:only-child))]:row-auto [@container_alert_(max-width:28em)]:[&>.c-alert-action:not(:has(>[class*=c-button--size-icon]:only-child))]:justify-self-start',
].join(' ')

// An AlertMedia is a panel at the start, full height: it takes the first column over every row (the text beside it), and
// the alert keeps 12px above and below its text and 16px at its end, while the panel reaches the top, bottom and start
// edges. Without the row gap, a description keeps its 4px with a margin; the alert clips the panel to its corners.
const alertMedia = [
  'has-[>.c-alert-media]:grid-cols-[auto_1fr] has-[>.c-alert-media]:gap-y-0 has-[>.c-alert-media]:py-3 has-[>.c-alert-media]:ps-0 has-[>.c-alert-media]:pe-4 has-[>.c-alert-media]:overflow-hidden',
  '[&>.c-alert-media~:not(.c-alert-action)]:col-[2] has-[>.c-alert-media]:[&>.c-alert-description]:mt-1',
  'has-[>.c-alert-action]:has-[>.c-alert-media]:grid-cols-[auto_1fr_auto]',
  '[@container_alert_(max-width:28em)]:has-[>.c-alert-media]:[&>.c-alert-action:not(:has(>[class*=c-button--size-icon]:only-child))]:col-[2/-1] [@container_alert_(max-width:28em)]:has-[>.c-alert-media]:[&>.c-alert-action:not(:has(>[class*=c-button--size-icon]:only-child))]:mt-1',
].join(' ')

type AlertVariant = 'default' | 'primary' | 'destructive' | 'success' | 'warning'

type AlertAppearance = 'outline' | 'soft' | 'outline-tone' | 'soft-tone' | 'soft-headline' | 'soft-note' | 'solid'

type AlertProps = ComponentProps<'div'> & {
  variant?: AlertVariant
  /**
   * `outline` (a border on the card's surface, the default), `soft` (the tone's tint, no border), `outline-tone` (the
   * border and the words in the tone), `soft-tone` (the tint, the words in the tone) or `solid` (the tone fills it).
   */
  appearance?: AlertAppearance
  /** `sm`: a compact note inside a card (10px × 12px round it, caption text, a 16px icon). */
  size?: 'default' | 'sm'
  live?: boolean
}

function Alert({ variant = 'default', appearance = 'outline', size = 'default', live = false, className, ...props }: AlertProps) {
  return (
    <div
      data-slot="alert"
      data-variant={variant}
      data-appearance={appearance}
      data-size={size}
      role={live ? 'alert' : undefined}
      className={cn(
        variant === 'destructive' && 'tone-danger',
        alertGrid,
        alertTone,
        alertAppearance,
        alertAction,
        alertMedia,
        alertIn,
        alertIcon,
        className,
      )}
      {...props}
    />
  )
}

// As shadcn's: a link in the title or the words is underlined, and turns to the text's colour under the pointer.
const links = '[&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground'

/** A `div`, as shadcn's. */
function AlertTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="alert-title" className={cn('text-body font-label leading-label tracking-(--tracking-label) [text-transform:var(--label-transform)]', links, enterAlertTitle, className)} {...props} />
}

/**
 * The alert's words, as wide as the alert, as shadcn's. `measure="prose"` keeps them a reading measure wide (60ch),
 * for a long text in a wide alert.
 */
function AlertDescription({ measure = 'full', className, ...props }: ComponentProps<'div'> & { measure?: 'prose' | 'full' }) {
  return (
    <div
      data-slot="alert-description"
      className={cn('c-alert-description text-sm leading-[1.5] text-muted-foreground [&_p+p]:mt-1', links, measure === 'prose' && 'max-w-[60ch]', enterAlertDescription, className)}
      {...props}
    />
  )
}

/** Buttons or links at the alert's end, beside its title and description, as in shadcn. */
function AlertAction({ placement = 'end', className, ...props }: ComponentProps<'div'> & { /** `below`: under the text instead of at its end. */ placement?: 'end' | 'below' }) {
  return <div data-slot="alert-action" data-placement={placement} className={cn('c-alert-action', enterAlertAction, className)} {...props} />
}

/**
 * A full-height panel at the alert's start for its icon, as in a file scan's or a sync's notice: the soft fill of the
 * alert's tone, a divider at its end in the alert's border colour, the icon centred in the tone's colour (20px unless
 * the Icon takes a size). It pops in like the alert's own icon.
 */
function AlertMedia({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-media"
      className={cn(
        'c-alert-media col-[1] row-[1/span_3] -my-3 flex items-center justify-center px-3 border-e border-e-halo bg-(--alert-tint) text-(--alert-ink)',
        '[&>svg]:size-5 [&>svg]:[--icon-size:20px]',
        alertIcon,
        className,
      )}
      {...props}
    />
  )
}

export { Alert, AlertAction, AlertDescription, AlertMedia, AlertTitle }
export type { AlertAppearance, AlertProps, AlertVariant }
