'use client'

import {
  Progress as ProgressPrimitive,
  ProgressIndicator as ProgressIndicatorPrimitive,
  ProgressLabel as ProgressLabelPrimitive,
  ProgressTrack as ProgressTrackPrimitive,
  ProgressValue as ProgressValuePrimitive,
} from '@ui-sdk/react/progress'
import {
  Children,
  createContext,
  isValidElement,
  use,
  useEffect,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/cn'
import { NumberRoll } from '@/components/ui/number-roll'

// The fill's colour follows a tone class on any ancestor (.tone-danger, .tone-success, .tone-warning); inside a `tint-*`
// (app/globals.css) the fill takes the tint's fill and the track its line. A scene can resize a ring to its stage with
// --progress-ring-fit (the SVG scales, its strokes with it).
const toneFill = 'in-[.tone-danger]:bg-(--destructive) in-[.tone-success]:bg-(--success) in-[.tone-warning]:bg-(--warning)'
const toneStroke = 'in-[.tone-danger]:stroke-(--destructive) in-[.tone-success]:stroke-(--success) in-[.tone-warning]:stroke-(--warning)'
// After Keyframery's: a finished task turns the fill to success (300ms), unless a tone says otherwise.
const completeFill = 'data-complete:not-in-[.tone-danger]:not-in-[.tone-warning]:bg-(--success)'
const completeStroke = 'group-data-complete/ring:not-in-[.tone-danger]:not-in-[.tone-warning]:stroke-(--success)'

type Styled<T> = Omit<T, 'className'> & { className?: string }

type ProgressOrientation = 'horizontal' | 'vertical'

type ProgressShape = 'pill' | 'rounded' | 'sharp'

// The track's and the fill's ends, read from the root: pill (the default), the small radius, or square.
const shapeEnds = 'group-data-[shape=rounded]/progress:rounded-(--radius-sm) group-data-[shape=sharp]/progress:rounded-none'

type ProgressProps = Styled<ComponentProps<typeof ProgressPrimitive>> & {
  /** `vertical` fills the track from the bottom up, with the value above it and the label below. */
  orientation?: ProgressOrientation
  /** The ends of the track and the fill: `pill` (default), `rounded` on the small radius, or `sharp`. */
  shape?: ProgressShape
}

/** Whether `children` holds a track anywhere in the elements written there (not inside another component). */
function hasTrack(children: ReactNode): boolean {
  return Children.toArray(children).some(
    (child) =>
      isValidElement<{ children?: ReactNode }>(child) &&
      (child.type === ProgressTrack || hasTrack(child.props.children)),
  )
}

/**
 * The progress bar. As shadcn's, it draws its own track and fill: `<Progress value={50} />`, or with a
 * `ProgressLabel` and `ProgressValue` inside. Write a `ProgressTrack` among its children to draw them yourself.
 */
function Progress({ className, orientation = 'horizontal', shape = 'pill', children, ...props }: ProgressProps) {
  const drawn = typeof children === 'function' || hasTrack(children)
  return (
    <ProgressPrimitive
      className={cn(
        // --progress-thickness is the track's thickness, --progress-length its length when vertical.
        'group/progress grid w-full grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-2 [--progress-length:160px] [--progress-thickness:6px]',
        // Vertical: the value on top, the track filling from the bottom, the label below.
        'data-[orientation=vertical]:w-auto data-[orientation=vertical]:grid-cols-[auto] data-[orientation=vertical]:items-end data-[orientation=vertical]:justify-items-center',
        className,
      )}
      data-orientation={orientation}
      data-shape={shape}
      {...props}
    >
      {drawn ? (
        children
      ) : (
        <>
          {children}
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </>
      )}
    </ProgressPrimitive>
  )
}

type ProgressLabelVariant = 'default' | 'muted' | 'caption'

type ProgressLabelProps = Styled<ComponentProps<typeof ProgressLabelPrimitive>> & {
  /** `muted`: in the muted text colour, as under a ring. `caption`: muted and at the caption size, as under a column of bars. */
  variant?: ProgressLabelVariant
}

function ProgressLabel({ className, variant = 'default', ...props }: ProgressLabelProps) {
  return (
    <ProgressLabelPrimitive
      data-variant={variant}
      className={cn(
        'text-sm font-label leading-label',
        'data-[variant=muted]:text-muted-foreground data-[variant=caption]:text-muted-foreground data-[variant=caption]:text-caption',
        'group-data-[orientation=vertical]/progress:order-1 group-data-[orientation=vertical]/progress:text-center in-[.c-progress-ring]:order-1',
        className,
      )}
      {...props}
    />
  )
}

function ProgressValue({
  className,
  children,
  ...props
}: Styled<ComponentProps<typeof ProgressValuePrimitive>>) {
  return (
    <ProgressValuePrimitive
      className={cn(
        // After Keyframery's: the value's digits roll to the new one (NumberRoll), and it darkens once complete.
        'text-muted-foreground text-sm leading-label tabular-nums group-data-[orientation=vertical]/progress:-order-1',
        'transition-colors duration-[calc(150ms*var(--motion-speed))] data-complete:text-foreground motion-reduce:transition-none!',
        'in-[.c-progress-ring-center]:text-foreground in-[.c-progress-ring-center]:text-subheading in-[.c-progress-ring-center]:[font-weight:var(--font-weight-heading)]',
        className,
      )}
      {...props}
    >
      {children ?? ((state: { text: string }) => <NumberRoll text={state.text} />)}
    </ProgressValuePrimitive>
  )
}

function ProgressTrack({
  className,
  ...props
}: Styled<ComponentProps<typeof ProgressTrackPrimitive>>) {
  return (
    <ProgressTrackPrimitive
      className={cn(
        // An inset ring, not a border: the 1px edge must not shrink the fill.
        'relative col-span-full h-(--progress-thickness) overflow-hidden rounded-pill bg-(--tint-line,var(--track)) shadow-[inset_0_0_0_1px_var(--track-border)]',
        shapeEnds,
        'group-data-[orientation=vertical]/progress:col-auto group-data-[orientation=vertical]/progress:h-(--progress-length) group-data-[orientation=vertical]/progress:w-(--progress-thickness)',
        className,
      )}
      {...props}
    />
  )
}

type ProgressFill = 'solid' | 'gradient' | 'flow' | 'striped'

// What moves inside a `flow` or `striped` fill, one loop of it: a wave of the soft accent drifting left in 2.4s, or
// stripes of the colour written on the accent sliding right by one 16px tile in 0.8s. Still under reduced motion.
const fillLoops = {
  flow: { from: '200% 0%', to: '0% 0%', ms: 2400 },
  striped: { from: '0px 0px', to: '16px 0px', ms: 800 },
}
const fills = [
  // The gradient replaces the fill's colour, as a background shorthand would: its soft start lets the track show through.
  'data-[fill=gradient]:bg-[linear-gradient(90deg,var(--brand-soft),var(--brand))] data-[fill=gradient]:bg-transparent',
  'data-[fill=flow]:bg-[linear-gradient(90deg,var(--brand),var(--brand-soft),var(--brand))] data-[fill=flow]:[background-size:200%_100%]',
  'data-[fill=striped]:[--progress-stripe:color-mix(in_srgb,var(--brand-foreground)_28%,transparent)] data-[fill=striped]:[background-size:16px_16px]',
  'data-[fill=striped]:bg-[linear-gradient(45deg,var(--progress-stripe)_25%,transparent_25%,transparent_50%,var(--progress-stripe)_50%,var(--progress-stripe)_75%,transparent_75%,transparent)]',
].join(' ')

type ProgressIndicatorProps = Styled<ComponentProps<typeof ProgressIndicatorPrimitive>> & {
  /** The fill: `solid` (default), a `gradient` from the soft accent, a `flow` of it drifting, or moving `striped` bands. */
  fill?: ProgressFill
}

function ProgressIndicator({ className, fill = 'solid', ref, ...props }: ProgressIndicatorProps) {
  const own = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const node = own.current
    const loop = fill === 'flow' || fill === 'striped' ? fillLoops[fill] : undefined
    if (!node || !loop || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const speed = Number.parseFloat(getComputedStyle(node).getPropertyValue('--motion-speed')) || 1
    const run = node.animate([{ backgroundPosition: loop.from }, { backgroundPosition: loop.to }], {
      duration: loop.ms * speed,
      iterations: Infinity,
    })
    return () => run.cancel()
  }, [fill])
  return (
    <ProgressIndicatorPrimitive
      ref={(node: HTMLDivElement | null) => {
        own.current = node
        if (typeof ref === 'function') ref(node)
        else if (ref) ref.current = node
      }}
      data-fill={fill}
      className={cn(
        // After Keyframery's: the fill moves to a new value on the glide curve in 700ms, and changes colour in 300ms.
        'c-progress-indicator h-full rounded-pill bg-(--tint-fill,var(--brand))',
        shapeEnds,
        completeFill,
        toneFill,
        fills,
        '[transition:width_calc(700ms*var(--motion-speed))_var(--ease-glide),height_calc(700ms*var(--motion-speed))_var(--ease-glide),background-color_calc(300ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none!',
        'data-indeterminate:w-[30%] data-indeterminate:animate-[kit-progress-sweep_1.3s_cubic-bezier(0.65,0,0.35,1)_infinite]',
        // Vertical, ui-sdk still sets the width inline: min-width keeps it full across, and the height reads the value.
        'group-data-[orientation=vertical]/progress:absolute group-data-[orientation=vertical]/progress:bottom-0 group-data-[orientation=vertical]/progress:h-(--progress-value,0%) group-data-[orientation=vertical]/progress:min-w-full',
        'group-data-[orientation=vertical]/progress:data-indeterminate:h-[30%] group-data-[orientation=vertical]/progress:data-indeterminate:animate-[kit-progress-rise_1.3s_cubic-bezier(0.65,0,0.35,1)_infinite]',
        'motion-reduce:data-indeterminate:w-full motion-reduce:data-indeterminate:animate-none! motion-reduce:data-indeterminate:opacity-40 motion-reduce:group-data-[orientation=vertical]/progress:data-indeterminate:h-full',
        className,
      )}
      {...props}
    />
  )
}

type RingGeometry = {
  size: number
  thickness: number
  trackThickness: number
  sweep: number
}

const RingContext = createContext<RingGeometry>({
  size: 96,
  thickness: 8,
  trackThickness: 8,
  sweep: 360,
})

type ProgressRingProps = Omit<Styled<ComponentProps<typeof ProgressPrimitive>>, 'style'> & {
  style?: CSSProperties
  /** The ring's outer size, in px. */
  size?: number
  /** The arc's stroke width, in px. */
  thickness?: number
  /** The track's stroke width, in px. Defaults to `thickness`. */
  trackThickness?: number
  /** How much of the circle the track covers, in degrees: 360 for a ring, 270 for a three-quarter gauge with its gap at the bottom. */
  sweep?: number
  /** The arc's ends: round or square. */
  cap?: 'round' | 'square'
}

/**
 * A circular progress: the same ui-sdk Progress (a named `progressbar` with
 * its value), drawn as an SVG ring or arc. With no children it shows
 * `ProgressRingCircle` with the value in its middle; compose it with a
 * `ProgressLabel` beside or below the circle.
 */
function ProgressRing({
  className,
  style,
  size = 96,
  thickness = 8,
  trackThickness = thickness,
  sweep = 360,
  cap = 'round',
  children,
  ...props
}: ProgressRingProps) {
  const geometry = { size, thickness, trackThickness, sweep: Math.min(Math.max(sweep, 1), 360) }
  return (
    <RingContext value={geometry}>
      <ProgressPrimitive
        className={cn('group/ring c-progress-ring inline-grid justify-items-center gap-2 text-center', className)}
        data-cap={cap}
        style={{ '--progress-ring-size': `${size}px`, ...style } as CSSProperties}
        {...props}
      >
        {children ?? <ProgressRingCircle />}
      </ProgressPrimitive>
    </RingContext>
  )
}

type ProgressRingCircleProps = Omit<
  Styled<ComponentProps<typeof ProgressTrackPrimitive>>,
  'children'
> & {
  /** What sits in the middle of the ring. Defaults to the formatted value (`ProgressValue`). */
  children?: ReactNode
}

/** The ring itself: its track, the arc that fills with the value, and what sits in its middle. */
function ProgressRingCircle({ className, children, ...props }: ProgressRingCircleProps) {
  const { size, thickness, trackThickness, sweep } = use(RingContext)
  const center = size / 2
  const radius = (size - Math.max(thickness, trackThickness)) / 2
  // A full ring starts at 12 o'clock; an arc is turned so its gap sits at the bottom.
  const start = sweep >= 360 ? -90 : 90 + (360 - sweep) / 2
  const share = sweep / 360
  return (
    <ProgressTrackPrimitive
      className={cn('relative grid size-(--progress-ring-fit,var(--progress-ring-size)) place-items-center', className)}
      {...props}
    >
      {(state) => (
        <>
          <svg
            className="absolute inset-0 size-full overflow-visible group-data-indeterminate/ring:animate-[kit-progress-spin_1.2s_linear_infinite] motion-reduce:group-data-indeterminate/ring:animate-none! motion-reduce:group-data-indeterminate/ring:opacity-40"
            viewBox={`0 0 ${size} ${size}`}
            width={size}
            height={size}
            aria-hidden="true"
            focusable="false"
          >
            <g transform={`rotate(${start} ${center} ${center})`}>
              <circle
                data-slot="progress-ring-track"
                className="fill-none stroke-(--tint-line,var(--track)) group-data-[cap=round]/ring:[stroke-linecap:round]"
                cx={center}
                cy={center}
                r={radius}
                strokeWidth={trackThickness}
                pathLength={100}
                strokeDasharray={sweep < 360 ? `${sweep / 3.6} 100` : undefined}
              />
              {state.percent !== 0 && (
                <circle
                  data-slot="progress-ring-indicator"
                  className={cn(
                    'fill-none stroke-(--tint-fill,var(--brand)) group-data-[cap=round]/ring:[stroke-linecap:round]',
                    completeStroke,
                    toneStroke,
                    '[transition:stroke-dasharray_calc(700ms*var(--motion-speed))_var(--ease-glide),stroke_calc(300ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none',
                  )}
                  cx={center}
                  cy={center}
                  r={radius}
                  strokeWidth={thickness}
                  pathLength={100}
                  strokeDasharray={
                    state.percent === null ? `${25 * share} 100` : `${state.percent * share} 100`
                  }
                />
              )}
            </g>
          </svg>
          <div data-slot="progress-ring-center" className="c-progress-ring-center relative grid place-items-center gap-0.5 p-2">
            {children ?? <ProgressValue />}
          </div>
        </>
      )}
    </ProgressTrackPrimitive>
  )
}

export {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressRing,
  ProgressRingCircle,
  ProgressTrack,
  ProgressValue,
}
export type { ProgressFill, ProgressIndicatorProps, ProgressLabelProps, ProgressLabelVariant, ProgressOrientation, ProgressProps, ProgressShape, ProgressRingCircleProps, ProgressRingProps }
