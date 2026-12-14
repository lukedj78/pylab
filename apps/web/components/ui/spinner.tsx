import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { enterSpinner } from '@/components/ui/enter'
import { Icon, type IconName } from '@/components/ui/icon'

/**
 * What turns: `ring` (an arc that stretches and shrinks as it goes round a faint ring, the default), `spokes` (eight
 * spokes fading one after another around the dial), `dots` (three dots hopping in turn), `rotate` (an arrow going
 * round), `pinwheel`, `refresh` (two arrows, turning backwards), `dashed-circle` and `dashed-square` (a dashed edge
 * turning slowly), `gear`, and `orbit` (a dot circling a center on a faint ring).
 */
type SpinnerShape =
  | 'ring'
  | 'spokes'
  | 'dots'
  | 'rotate'
  | 'pinwheel'
  | 'refresh'
  | 'dashed-circle'
  | 'dashed-square'
  | 'gear'
  | 'orbit'

type SpinnerProps = Omit<ComponentProps<'svg'>, 'children'> & {
  shape?: SpinnerShape
  /**
   * `default` is shadcn's 16px, which a size class (`size-6`) or a parent that sizes its svgs (a Button) changes.
   * `text` is the kit's, 1.25em, so it grows with the words beside it, whatever its parent does to svgs.
   */
  size?: 'default' | 'text'
}

// The faint ring under the arc and the orbit: the spinner's own colour, faded.
const track = 'opacity-[0.16]'
const spokes = Array.from({ length: 8 }, (_, index) => index)

// `ring`, `spokes`, `dots` and `orbit` are drawn here, since the CSS moves their parts one by one; the other shapes are
// icons from the design's set, at its stroke, nested as an svg of their own (their grid may not be 24 units).
const icon = (name: IconName) => <Icon name={name} size={24} />

const shapes: Record<SpinnerShape, ReactNode> = {
  ring: (
    <g fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round">
      <circle className={cn(track)} cx="12" cy="12" r="9.5" />
      {/* After Keyframery's: the arc stretches to most of the ring and shrinks again (1.5s) as the whole turns. */}
      <circle
        className="c-spinner-arc origin-center -rotate-90 [stroke-dasharray:72_100] animate-[kit-spinner-arc_calc(1500ms*var(--motion-speed))_var(--ease-out)_infinite] motion-reduce:animate-none"
        cx="12"
        cy="12"
        r="9.5"
        pathLength="100"
      />
    </g>
  ),
  spokes: (
    <g fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round">
      {/* After Keyframery's: each spoke lights and fades (800ms), the next one 100ms later, so the light goes round. */}
      {spokes.map((index) => (
        <line
          key={index}
          className="animate-[kit-spinner-spoke_calc(800ms*var(--motion-speed))_linear_infinite] [animation-delay:calc((var(--spoke)*100ms-800ms)*var(--motion-speed))] motion-reduce:animate-none"
          style={{ '--spoke': index } as CSSProperties}
          x1="12"
          y1="3"
          x2="12"
          y2="7"
          transform={`rotate(${index * 45} 12 12)`}
        />
      ))}
    </g>
  ),
  dots: (
    <g fill="currentColor" stroke="none">
      {/* Three dots hop 4px in turn, 150ms apart, and come back fainter. */}
      {[5, 12, 19].map((cx, index) => (
        <circle
          key={cx}
          className="animate-[kit-spinner-dot_calc(900ms*var(--motion-speed))_var(--ease-glide)_infinite] [animation-delay:calc(var(--dot)*150ms*var(--motion-speed))] motion-reduce:animate-none"
          style={{ '--dot': index } as CSSProperties}
          cx={cx}
          cy="12"
          r="2.5"
        />
      ))}
    </g>
  ),
  rotate: icon('rotate-cw'),
  pinwheel: icon('loader-pinwheel'),
  refresh: icon('refresh-ccw'),
  'dashed-circle': icon('circle-dashed'),
  'dashed-square': icon('square-dashed'),
  gear: icon('settings'),
  orbit: (
    <g fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle className={cn(track)} cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="3" r="2.25" fill="currentColor" stroke="none" />
    </g>
  ),
}

// After Keyframery's: it takes the colour of the text around it, so it reads wherever it sits (a filled button, a
// bright surface); give it a colour to set it apart.
const spinner = 'inline-block flex-none align-middle text-current overflow-visible'

// What turns is the drawing inside, so the svg itself keeps its entrance (a pop) and any transform a caller gives it.
const turn = [
  'origin-center [transform-box:view-box] animate-[kit-spinner-turn_calc(780ms*var(--motion-speed))_linear_infinite]',
  'group-data-[shape=refresh]/spinner:[animation-direction:reverse] group-data-[shape=dashed-circle]/spinner:[animation-duration:calc(3s*var(--motion-speed))] group-data-[shape=dashed-square]/spinner:[animation-duration:calc(3s*var(--motion-speed))] group-data-[shape=gear]/spinner:[animation-duration:calc(3s*var(--motion-speed))] group-data-[shape=orbit]/spinner:[animation-duration:calc(1.2s*var(--motion-speed))]',
  // Spokes and dots move their parts, not the whole.
  'group-data-[shape=spokes]/spinner:animate-none group-data-[shape=dots]/spinner:animate-none',
  // Under reduced motion every shape breathes instead, over the shapes' own direction and duration.
  'motion-reduce:animate-[kit-spinner-breathe_1.6s_ease-in-out_infinite_alternate]!',
].join(' ')

// As shadcn's: an svg with role="status", named "Loading" unless aria-label says what is loading.
function Spinner({ shape = 'ring', size = 'default', className, ...props }: SpinnerProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      role="status"
      aria-label="Loading"
      data-slot="spinner"
      data-shape={shape}
      data-size={size}
      className={cn('group/spinner', spinner, size === 'text' ? '[&[data-size=text]]:size-[1.25em]' : 'size-4', enterSpinner, className)}
      {...props}
    >
      <g className={turn}>{shapes[shape] ?? shapes.ring}</g>
    </svg>
  )
}

export { Spinner }
export type { SpinnerProps, SpinnerShape }
