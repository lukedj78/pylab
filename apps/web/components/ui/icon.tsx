'use client'

// An icon by name, drawn by the icon set of the design around it:
// <Icon name="chevron-down" />. The names and their glyphs in Lucide,
// Hugeicons and Phosphor are in ./icon-names.ts; IconSetProvider says which set
// draws them. A project that keeps one set can also pass any icon of that set as
// the name itself (<Icon name={Building06Icon} />): drawn the same way, it doesn't
// follow a change of set, so a design that switches sets keeps to kit names. Size and stroke are the design's tokens (--icon-size,
// --icon-stroke), read in the classes below; Phosphor has weights instead of a
// stroke, so the provider turns the design's stroke into one.
// Drawings that aren't library icons (logos, chart marks, the Gantt's diamond)
// stay SVG in their own files.
import { HugeiconsIcon } from '@hugeicons/react'
import { createContext, use, useMemo, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { iconNames, phosphorWeight, type IconGlyphs, type IconName, type IconSet, type PhosphorWeight } from '@/components/ui/icon-names'

const IconSetContext = createContext<{ set: IconSet; weight: PhosphorWeight }>({
  set: 'lucide',
  weight: 'regular',
})

type IconSetProviderProps = {
  /** The set that draws every Icon inside: the design's `icons` in themes/registry.json. */
  set: IconSet
  /**
   * The design's --icon-stroke. Lucide and Hugeicons read the token in CSS; only
   * Phosphor needs it here, to pick its weight.
   */
  stroke?: number
  children?: ReactNode
}

function IconSetProvider({ set, stroke = 1.5, children }: IconSetProviderProps) {
  const weight = phosphorWeight(stroke)
  const value = useMemo(() => ({ set, weight }), [set, weight])
  return <IconSetContext value={value}>{children}</IconSetContext>
}

/** The icon set drawing the icons here ('lucide' outside any provider). */
function useIconSet(): IconSet {
  return use(IconSetContext).set
}

/** An icon of the project's own set: Hugeicons' data, or a Lucide or Phosphor component. */
type IconGlyph = IconGlyphs[IconSet]

type IconProps = {
  /**
   * The icon: a kit name (`"chevron-down"`), drawn by the set of the design around it, or any icon of the set the
   * project declares (IconSetProvider's `set`, the design's `icons`) imported from its library: `Building06Icon` from
   * @hugeicons/core-free-icons, `Building2` from lucide-react, `Buildings` from @phosphor-icons/react. An imported icon
   * is sized and stroked like a named one; it stays the same drawing whatever the set.
   */
  name: IconName | IconGlyph
  /** A size for this icon only (a number is pixels); otherwise the design's --icon-size. */
  size?: number | string
  className?: string
  style?: CSSProperties
  /** Names the icon for assistive technology. Without it the icon is decorative and hidden. */
  'aria-label'?: string
  /** Draws the shape filled, for an on state (a liked heart, a chosen star): Phosphor's fill weight, a solid fill in the stroked sets. */
  filled?: boolean
}

// The side is the design's --icon-size. Lucide and Hugeicons draw strokes on a 24-unit grid, and the design's
// --icon-stroke replaces theirs: Lucide sets it once on the svg, Hugeicons on every shape, so the class reaches the
// shapes. A filled icon fills the stroked sets' shapes; Phosphor switches to its fill weight instead. A component
// that sizes or strokes its icons (`[&_svg]:size-4`, --icon-stroke on a parent) or Icon's `size` still wins.
const setClass: Record<IconSet, string> = {
  lucide: '[stroke-width:var(--icon-stroke,1.5)]',
  hugeicons: '[&_:is(path,circle,ellipse,line,polyline,polygon,rect)]:[stroke-width:var(--icon-stroke,1.5)]',
  phosphor: '',
}
const filledClass: Record<IconSet, string> = {
  lucide: 'fill-current',
  hugeicons: 'fill-current [&_:is(path,circle,ellipse,polygon,rect)]:fill-current',
  phosphor: '',
}

/** Which library a glyph comes from: Hugeicons' are data (an array), Lucide's and Phosphor's components. */
function glyphSet(glyph: IconGlyph, declared: IconSet): IconSet {
  if (Array.isArray(glyph)) return 'hugeicons'
  return declared === 'phosphor' ? 'phosphor' : 'lucide'
}

function Icon({ name, size, className, style, 'aria-label': label, filled = false }: IconProps) {
  const { set: declared, weight } = use(IconSetContext)
  const glyph = typeof name === 'string' ? undefined : name
  const set = glyph ? glyphSet(glyph, declared) : declared
  if (glyph && process.env.NODE_ENV !== 'production' && (set === 'hugeicons') !== (declared === 'hugeicons'))
    console.warn(`Icon: a ${set === 'hugeicons' ? 'Hugeicons' : 'Lucide or Phosphor'} glyph inside a ${declared} design: pass an icon of the declared set, or a kit name.`)
  const drawing = glyph ?? iconNames[name as IconName][set]
  const side = typeof size === 'number' ? `${size}px` : size
  // Icon's own size is --icon-size on the icon, `!` so it beats a parent's `[&_svg]:size-4` as the inline width did.
  const props = {
    'data-slot': 'icon',
    'data-icon': glyph ? 'imported' : (name as IconName),
    'data-set': set,
    'data-sized': side === undefined ? undefined : '',
    'data-filled': filled ? '' : undefined,
    className: cn('flex-none size-[var(--icon-size,16px)] data-sized:size-(--icon-size)!', setClass[set], filled && filledClass[set], className),
    ...(label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true, focusable: 'false' as const }),
  }

  if (set === 'hugeicons')
    return <HugeiconsIcon {...props} icon={drawing as IconGlyphs['hugeicons']} style={{ '--icon-size': side, ...style } as CSSProperties} />
  if (set === 'phosphor') {
    const Glyph = drawing as IconGlyphs['phosphor']
    const drawn = filled ? 'fill' : weight
    return <Glyph {...props} weight={drawn} data-weight={drawn} style={{ '--icon-size': side, ...style } as CSSProperties} />
  }
  const Glyph = drawing as IconGlyphs['lucide']
  return <Glyph {...props} style={{ '--icon-size': side, ...style } as CSSProperties} />
}

export { Icon, IconSetProvider, useIconSet }
export type { IconGlyph, IconName, IconProps, IconSet, IconSetProviderProps, PhosphorWeight }
