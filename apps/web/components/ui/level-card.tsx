import { createElement, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Badge } from '@/components/ui/badge'
import { Card, CardDescription, CardTitle } from '@/components/ui/card'

type LevelCardLayout = 'row' | 'tile'
/** `main`: the main line (the code in the link's colour). `branch`: a line that leaves it (the code and the edge in violet). */
type LevelCardTone = 'main' | 'branch'
/**
 * `plain`: the card's own edge. `fork`: the card where the branch leaves the main line, its edge in the branch's colour.
 * `dashed`: the end of a branch, not a lesson but a test: a dashed edge on a violet tint.
 */
type LevelCardEdge = 'plain' | 'fork' | 'dashed'

type LevelCardProps = Omit<ComponentProps<'div'>, 'title'> & {
  /** A row, one level under another (a phone, a list), or a tile, one level beside another with the code and the tag on top. */
  layout?: LevelCardLayout
  tone?: LevelCardTone
  edge?: LevelCardEdge
  /** The level's short code: `P1`, `A3`, `E`. */
  code: ReactNode
  /** The level's name: it is the card's heading. */
  name: ReactNode
  /** The heading's level, 3 by default (cards under a section's `h2`). */
  headingLevel?: 2 | 3 | 4 | 5 | 6
  /** What it covers, in a line or two. */
  topics: ReactNode
  /** A word in the corner: the range of marks it covers, `optional`, the fork's name. Leave it out for none. */
  tag?: ReactNode
  /** The tag in the branch's colour, for the one that says where the branch leaves. */
  tagTone?: 'plain' | 'violet'
  /** In a `tile`: the tag beside the code (`top`, the default) or under what it covers (`bottom`). A row keeps it at the end. */
  tagAt?: 'top' | 'bottom'
}

// The card holds still: a page that wants it to arrive plays its own entrance (a class on the card), so neither the
// card nor its parts rise on their own beat.
const still = 'animate-none'

// A branch's edges are the violet at a strength that reads on the card; a design that wants an exact line styles the
// card by its `data-tone` and `data-edge`.
const edges: Record<LevelCardTone, Record<LevelCardEdge, string>> = {
  main: {
    plain: '',
    fork: 'border-violet',
    dashed: 'border-dashed border-violet bg-violet-soft',
  },
  branch: {
    plain: 'border-[color-mix(in_srgb,var(--violet)_24%,transparent)]',
    fork: 'border-violet',
    dashed: 'border-dashed border-[color-mix(in_srgb,var(--violet)_50%,transparent)] bg-violet-soft',
  },
}

/**
 * A level or a module of a course as a card: its code (P1…P5, A1…A5, E), its name, what it covers and a tag, on the
 * main line or on a branch (violet). In a `row` it sits under the one before (a phone, a list); in a `tile` it stands
 * in a column of its own, as in a graph drawn from left to right. It is an `article`; its name is a heading, so a page's
 * levels stay readable in order.
 */
function LevelCard({
  layout = 'row',
  tone = 'main',
  edge = 'plain',
  code,
  name,
  headingLevel = 3,
  topics,
  tag,
  tagTone = 'plain',
  tagAt = 'top',
  className,
  ...props
}: LevelCardProps) {
  const tile = layout === 'tile'
  const tagBadge = tag ? (
    <Badge
      shape="square"
      size="sm"
      variant={tagTone === 'violet' ? 'violet' : 'secondary'}
      className={cn(
        still,
        'flex-none font-mono',
        tile ? 'px-1.5 py-0.5 text-[length:calc(var(--text-caption)-1px)]' : 'self-start px-2 sm:self-center',
        tile && tagAt === 'bottom' && 'self-start',
      )}
    >
      {tag}
    </Badge>
  ) : null
  const codeClass = cn('font-mono text-caption font-(--font-weight-heading) text-link', tone === 'branch' && 'text-violet')
  // The size comes before the leading in each list: a later size class would drop the leading before it.
  const title = (
    <CardTitle
      render={createElement(`h${headingLevel}`)}
      className={cn(
        still,
        'm-0 font-(--font-weight-heading) text-body',
        // A branch's tile is a step smaller: its names are longer and its column narrow.
        tile && tone === 'branch' && 'text-[length:calc(var(--text-body)-1px)]',
        !tile && 'sm:text-[length:calc(var(--text-body)+1px)]',
        tile ? 'leading-[1.25]' : 'leading-[1.3]',
      )}
    >
      {name}
    </CardTitle>
  )
  const description = (
    <CardDescription
      className={cn(
        still,
        'm-0',
        tile ? 'text-[length:calc(var(--text-caption)+0.5px)]' : 'mt-0.5 text-[length:calc(var(--text-sm)-1px)]',
        'leading-[1.4]',
      )}
    >
      {topics}
    </CardDescription>
  )
  return (
    <Card
      render={<article />}
      data-slot="level-card"
      data-layout={layout}
      data-tone={tone}
      data-edge={edge}
      className={cn(
        still,
        'gap-0',
        tile ? 'h-full gap-1.5 p-3.5' : 'flex-row gap-3 px-4 py-3.5 sm:items-center sm:gap-3.5',
        edges[tone][edge],
        className,
      )}
      {...props}
    >
      {tile ? (
        <>
          <div className="flex items-center justify-between gap-1.5">
            <span className={codeClass}>{code}</span>
            {tagAt === 'top' && tagBadge}
          </div>
          {title}
          {description}
          {tagAt === 'bottom' && tagBadge}
        </>
      ) : (
        <>
          <span className={cn(codeClass, 'mt-0.5 w-[26px] flex-none sm:mt-0')}>{code}</span>
          <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3.5">
            <div className="min-w-0 flex-1">
              {title}
              {description}
            </div>
            {tagBadge}
          </div>
        </>
      )}
    </Card>
  )
}

export { LevelCard }
export type { LevelCardEdge, LevelCardLayout, LevelCardProps, LevelCardTone }
