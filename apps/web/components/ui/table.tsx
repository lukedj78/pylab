'use client'

import { useCallback, useState, type ComponentProps } from 'react'
import { cn } from '@/lib/cn'

type TableAppearance = 'default' | 'square' | 'grid' | 'borderless' | 'plain' | 'striped-rows' | 'striped-columns' | 'key-value' | 'card' | 'inset'
type TableSticky = 'header' | 'first-column'
type TableDensity = 'standard' | 'snug'

// Each appearance sets the variables the frame and the lines read (--radius-surface, --halo, --border-muted), or
// draws over the cells: square corners; a line between columns too; no frame and no lines; every other row, or
// every other column, in --accent with no row lines; a record, its row headings filled in --accent with a line
// after them and its values in the text colour; a table that is part of a card, edge to edge.
const appearances = [
  'data-[appearance=square]:[--radius-surface:0px]',
  'data-[appearance=grid]:[&_:is(.c-table-head,.c-table-cell):not(:last-child)]:border-e data-[appearance=grid]:[&_:is(.c-table-head,.c-table-cell):not(:last-child)]:border-e-border-muted',
  'data-[appearance=borderless]:[--halo:transparent] data-[appearance=borderless]:[--border-muted:transparent]',
  // plain: no frame round the table, its lines kept (a detail inside a card's column, People's F2).
  'data-[appearance=plain]:[--halo:transparent] data-[appearance=plain]:rounded-none',
  'data-[appearance=striped-rows]:[--border-muted:transparent] data-[appearance=striped-rows]:[&_[data-slot=table-body]>tr:nth-child(odd)>*]:bg-accent',
  'data-[appearance=striped-columns]:[--border-muted:transparent] data-[appearance=striped-columns]:[&_tr>:nth-child(even)]:bg-accent',
  'data-[appearance=key-value]:[&_th[scope=row]]:bg-accent data-[appearance=key-value]:[&_th[scope=row]]:border-e data-[appearance=key-value]:[&_th[scope=row]]:border-e-border-muted data-[appearance=key-value]:[&_.c-table-cell]:text-foreground',
  // card: the table of People's cards, inside a `Card size="sm"`: no frame of its own, edge to edge of the card (out
  // of its 20px padding, the first and last cells taking it back), a line under every row, cells centred on theirs.
  'data-[appearance=card]:border-0 data-[appearance=card]:rounded-none data-[appearance=card]:-mx-5 data-[appearance=card]:w-[calc(100%+--spacing(10))]',
  'data-[appearance=card]:[&_:is(.c-table-head,.c-table-cell):first-child]:ps-5 data-[appearance=card]:[&_:is(.c-table-head,.c-table-cell):last-child]:pe-5 data-[appearance=card]:[&_.c-table-cell]:align-middle data-[appearance=card]:[&_.c-table-head]:align-middle',
  // inset: part of a card too, but inside its padding: no frame, a line under every row as wide as the card's text,
  // the first and last cells flush with it, the values in the text's ink (B6's F24).
  'data-[appearance=inset]:border-0 data-[appearance=inset]:rounded-none',
  'data-[appearance=inset]:[&_:is(.c-table-head,.c-table-cell):first-child]:ps-0 data-[appearance=inset]:[&_:is(.c-table-head,.c-table-cell):last-child]:pe-0 data-[appearance=inset]:[&_.c-table-cell]:align-middle data-[appearance=inset]:[&_.c-table-head]:align-middle data-[appearance=inset]:[&_.c-table-cell]:text-foreground',
].join(' ')

// snug: an app's records, rows of an even 52px (a cell's height is its row's least, so a longer one still grows) on
// 6px of padding, the header row 40px, as People's boards draw them; `standard` keeps the 12px padding. Rows joined
// in pairs (a record and its detail) keep theirs: the pair is the record.
const densities = [
  'data-[density=snug]:[&_tr:not([data-joined])>.c-table-cell]:h-13 data-[density=snug]:[&_tr:not([data-joined])>.c-table-cell]:py-1.5',
  'data-[density=snug]:[&_tbody_tr:not([data-joined])>.c-table-head]:h-13 data-[density=snug]:[&_tbody_tr:not([data-joined])>.c-table-head]:py-1.5',
  'data-[density=snug]:[&_thead_.c-table-head]:h-10 data-[density=snug]:[&_thead_.c-table-head]:py-1',
  // phoneDensity="tight": on a phone, rows in caption type 2px above and below, a short detail under figures (People's F2).
  'max-md:data-[phone-density=tight]:text-caption max-md:data-[phone-density=tight]:[&_.c-table-cell]:h-auto max-md:data-[phone-density=tight]:[&_.c-table-cell]:py-0.5',
  // A joined pair, snug: 10px under the record and under its detail, as the boards draw a document and how it is kept
  // (R2: 44px, then a 22px tag on 12px).
  'data-[density=snug]:[&_tr[data-joined]>.c-table-cell]:pb-2.5',
].join(' ')

// Stuck cells take an opaque ground, and a shadow where the border would scroll away.
const stuck = [
  'data-[sticky=header]:[&_thead_th]:sticky data-[sticky=header]:[&_thead_th]:top-0 data-[sticky=header]:[&_thead_th]:z-1 data-[sticky=header]:[&_thead_th]:bg-(--card) data-[sticky=header]:[&_thead_th]:shadow-[inset_0_-1px_0_var(--border-muted)]',
  'data-[sticky=first-column]:[&_tr>:first-child]:sticky data-[sticky=first-column]:[&_tr>:first-child]:start-0 data-[sticky=first-column]:[&_tr>:first-child]:bg-(--card) data-[sticky=first-column]:[&_tr>:first-child]:shadow-[inset_-1px_0_0_var(--border-muted)] rtl:data-[sticky=first-column]:[&_tr>:first-child]:shadow-[inset_1px_0_0_var(--border-muted)] data-[sticky=first-column]:[&_thead_tr>:first-child]:z-1',
].join(' ')

/**
 * A table in a rounded frame that scrolls sideways when it is wider than its room. `appearance` changes the frame
 * and the lines (see above); `sticky` keeps the header row, or the first column, in view while the table scrolls;
 * `density="snug"` sets even, lower rows (see above).
 */
function Table({
  appearance = 'default',
  sticky,
  density = 'standard',
  phoneDensity,
  cellAlign,
  className,
  ...props
}: Omit<ComponentProps<'table'>, 'align'> & {
  appearance?: TableAppearance
  sticky?: TableSticky
  density?: TableDensity
  /** `tight`: on a phone, caption type and rows 2px above and below. */
  phoneDensity?: 'tight'
  /** `top`: every body cell starts at its row's top, as a table of long cells reads (People's R17), whatever the appearance. */
  cellAlign?: 'top'
}) {
  // A table wider than its room scrolls sideways; then the keyboard has to reach it too (WCAG 2.1.1). After
  // Keyframery's, the edge it can still scroll toward softens (24px), so the cut reads as "more this way".
  const [edges, setEdges] = useState({ scrolls: false, start: false, end: false })
  const scroller = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const measure = () => {
      const room = el.scrollWidth - el.clientWidth
      // In right-to-left text scrollLeft runs from 0 down to -room.
      const at = Math.abs(el.scrollLeft)
      const next = { scrolls: room > 1, start: at > 1, end: room - at > 1 }
      setEdges((was) => (was.scrolls === next.scrolls && was.start === next.start && was.end === next.end ? was : next))
    }
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    return () => {
      el.removeEventListener('scroll', measure)
      observer.disconnect()
    }
  }, [])
  return (
    <div
      data-slot="table-container"
      data-appearance={appearance === 'default' ? undefined : appearance}
      data-sticky={sticky}
      data-density={density === 'standard' ? undefined : density}
      data-phone-density={phoneDensity}
      data-align={cellAlign}
      // A column flex box, so a height set around the table reaches the part that scrolls.
      className={cn(
        'c-table-container relative flex w-full min-h-0 flex-col overflow-hidden border border-halo rounded-surface bg-(--card)',
        appearances,
        densities,
        stuck,
        // Through tbody, so it outweighs an appearance's middle.
        'data-[align=top]:[&_tbody_.c-table-cell]:align-top data-[align=top]:[&_tbody_.c-table-head]:align-top',
      )}
    >
      {/* Positioned, so a control's hidden form input (absolutely placed) scrolls with the table, not past it. */}
      <div
        ref={scroller}
        data-slot="table-scroll"
        data-scroll-start={edges.start ? '' : undefined}
        data-scroll-end={edges.end ? '' : undefined}
        className={cn(
          'relative min-h-0 w-full overflow-x-auto rounded-[inherit] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-(--ring) focus-visible:-outline-offset-2',
          '[--fade-start:0px] [--fade-end:0px] data-scroll-start:[--fade-start:24px] data-scroll-end:[--fade-end:24px]',
          '[mask-image:linear-gradient(to_right,transparent,black_var(--fade-start),black_calc(100%-var(--fade-end)),transparent)] rtl:[mask-image:linear-gradient(to_left,transparent,black_var(--fade-start),black_calc(100%-var(--fade-end)),transparent)]',
        )}
        tabIndex={edges.scrolls ? 0 : undefined}
      >
        <table data-slot="table" className={cn('c-table w-full border-collapse text-sm leading-[1.5] text-start tabular-nums', className)} {...props} />
      </div>
    </div>
  )
}

function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" className={cn(className)} {...props} />
}

function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return (
    <tbody
      data-slot="table-body"
      className={cn(
        '[&>.c-table-row:last-child]:border-b-0 [&>.c-table-row:not([data-selected]):hover]:bg-accent',
        // Keyframery's rows: each rises 6px out of a 3px blur in 380ms on the glide, 28ms after the one above.
        '[&>tr]:[--kit-rise-y:6px] [&>tr]:[--kit-rise-blur:3px] [&>tr]:animate-[kit-rise_calc(380ms*var(--motion-speed))_var(--ease-glide)_calc((min(sibling-index(),16)-1)*28ms*var(--motion-speed))_backwards] motion-reduce:[&>tr]:animate-none!',
        className,
      )}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: ComponentProps<'tfoot'>) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn('font-label [&_.c-table-row]:border-b-0 [&_.c-table-row]:border-t [&_.c-table-row]:border-t-border-muted [&_.c-table-cell]:text-foreground', className)}
      {...props}
    />
  )
}

/** `muted`: a group's heading row, in the accent fill ("To decide · 2"). */
type TableTone = 'danger' | 'warning' | 'success' | 'info' | 'highlight' | 'muted'

// A tone fills with the tone's soft tint, as an inset shadow like the selection (no cell-by-cell seams); highlight
// fills with --highlight, its words in --highlight-foreground. Say the level in the row or cell too: the tint is
// never the only cue.
const toneFill =
  'data-[tone=danger]:shadow-[inset_0_0_0_100vmax_var(--destructive-soft)] data-[tone=warning]:shadow-[inset_0_0_0_100vmax_var(--warning-soft)] data-[tone=success]:shadow-[inset_0_0_0_100vmax_var(--success-soft)] data-[tone=info]:shadow-[inset_0_0_0_100vmax_var(--info-soft)] data-[tone=highlight]:shadow-[inset_0_0_0_100vmax_var(--highlight)] data-[tone=muted]:shadow-[inset_0_0_0_100vmax_var(--accent)]'

/**
 * `joined` ties a row to the one after it (`next`: no line between them) or before it (`previous`: its cells start
 * right under that row's): a row and what it brings under it across the table, the reading an agent made of it.
 */
function TableRow({ tone, joined, className, ...props }: ComponentProps<'tr'> & { tone?: TableTone; joined?: 'next' | 'previous' }) {
  return (
    <tr
      data-tone={tone}
      data-joined={joined}
      data-slot="table-row"
      className={cn(
        'c-table-row border-b border-border-muted transition-[background-color] duration-[calc(160ms*var(--motion-speed))] ease-out motion-reduce:transition-none',
        // An inset shadow, not a background: Chrome paints a row background cell by cell, which leaves hairline
        // seams once --selected is opaque.
        'data-selected:shadow-[inset_0_0_0_100vmax_var(--selected)] data-selected:text-selected-foreground data-selected:[&>.c-table-cell]:text-selected-foreground data-selected:[&>.c-table-head]:text-selected-foreground',
        toneFill,
        'data-[tone=highlight]:[&>.c-table-cell]:text-highlight-foreground data-[tone=highlight]:[&>.c-table-head]:text-highlight-foreground',
        'data-[joined=next]:border-b-0 data-[joined=previous]:[&>.c-table-cell]:pt-0',
        className,
      )}
      {...props}
    />
  )
}

type NumericProps = { numeric?: boolean }

const cellClass = 'py-3 ps-0 pe-(--space-16) text-start align-top first:ps-(--space-24) last:pe-(--space-24) data-numeric:text-end data-numeric:tabular-nums'

const headClass = {
  col: 'text-muted-foreground text-caption font-label [text-transform:var(--label-transform)] tracking-(--tracking-label) whitespace-nowrap align-bottom',
  row: 'text-foreground text-sm font-label normal-case tracking-[0] whitespace-normal align-top',
}

function TableHead({
  numeric,
  scope = 'col',
  className,
  ...props
}: ComponentProps<'th'> & NumericProps) {
  return (
    <th
      data-slot="table-head"
      data-numeric={numeric || undefined}
      scope={scope}
      className={cn('c-table-head', cellClass, scope === 'row' || scope === 'colgroup' ? headClass.row : headClass.col, className)}
      {...props}
    />
  )
}

/**
 * `ink`: the cell in the text's colour, not the quiet one, as a table of figures read across draws it (People's shifts
 * and timesheets); `mono`: times and codes in the monospace face, their digits aligned.
 */
function TableCell({ numeric, tone, ink, mono, className, ...props }: ComponentProps<'td'> & NumericProps & { tone?: TableTone; ink?: boolean; mono?: boolean }) {
  return (
    <td
      data-tone={tone}
      data-slot="table-cell"
      data-numeric={numeric || undefined}
      data-ink={ink || undefined}
      data-mono={mono || undefined}
      className={cn('c-table-cell text-muted-foreground', cellClass, toneFill, 'data-tone:not-data-[tone=highlight]:text-foreground data-[tone=highlight]:text-highlight-foreground data-ink:text-foreground data-mono:font-mono data-mono:tabular-nums', className)}
      {...props}
    />
  )
}

function TableCaption({ className, ...props }: ComponentProps<'caption'>) {
  return (
    <caption
      data-slot="table-caption"
      className={cn('caption-bottom py-(--space-16) px-(--space-24) border-t border-border-muted text-muted-foreground text-caption text-start', className)}
      {...props}
    />
  )
}

export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
}
export type { TableAppearance, TableDensity, TableSticky, TableTone }
