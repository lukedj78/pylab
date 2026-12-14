import { Switch as SwitchPrimitive, SwitchThumb } from '@ui-sdk/react/switch'
import { cva } from 'class-variance-authority'
import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/cn'

// Size: the track and its thumb (default 40 × 22 track, 16px thumb). Tone: the colour of the track when on.
// The thumb reads --thumb (its side) and sits 2px in from the track.
const switchVariants = cva('[--thumb:16px]', {
  variants: {
    size: {
      default: '',
      sm: 'h-[18px] w-8 [--thumb:12px]',
      lg: 'h-7 w-[52px] [--thumb:22px]',
    },
    shape: { default: '', square: 'rounded-sm' },
    tone: {
      default: '',
      danger: '[--checked:var(--destructive)] [--checked-foreground:var(--destructive-foreground)]',
      success: '[--checked:var(--success)] [--checked-foreground:var(--success-foreground)]',
      info: '[--checked:var(--info)] [--checked-foreground:var(--info-foreground)]',
      warning: '[--checked:var(--warning)] [--checked-foreground:var(--warning-foreground)]',
    },
  },
  defaultVariants: { size: 'default', tone: 'default', shape: 'default' },
})

type SwitchProps = Omit<ComponentProps<typeof SwitchPrimitive>, 'className'> & {
  size?: 'default' | 'sm' | 'lg'
  tone?: 'default' | 'danger' | 'success' | 'info' | 'warning'
  shape?: 'default' | 'square'
  /** Drawn in the track under the thumb (an icon or a word at each end); the default thumb still moves over them. */
  marks?: ReactNode
  className?: string
}

function Switch({ className, children, size, tone, shape, marks, ...props }: SwitchProps) {
  return (
    <SwitchPrimitive
      className={cn(
        'group/switch c-switch relative inline-flex h-[22px] w-10 flex-none items-center',
        'm-0 cursor-pointer rounded-pill border border-border bg-transparent px-0.5 py-0',
        'transition-[background-color,border-color] duration-[calc(200ms*var(--motion-speed))] ease-out motion-reduce:transition-none',
        'not-data-disabled:not-data-readonly:hover:border-muted-foreground data-checked:border-checked data-checked:bg-checked',
        'data-readonly:cursor-default data-disabled:cursor-not-allowed data-disabled:opacity-40',
        'data-invalid:border-(--destructive) data-invalid:outline-(--destructive) aria-invalid:border-(--destructive) aria-invalid:outline-(--destructive)',
        switchVariants({ size, tone, shape }),
        className,
      )}
      data-shape={shape}
      data-size={size ?? 'default'}
      {...props}
    >
      {children ?? (
        <>
          {marks}
          <SwitchThumb
          className={cn(
            // After Keyframery's: the thumb is placed by its two edges (logical, so it mirrors in right-to-left
            // text), 2px in from the track, 16px across. Moving, the leading edge goes in 260ms and the trailing
            // one follows in 420ms, 80ms late, both on the glide curve: the thumb stretches as it travels.
            'absolute inset-y-0 my-auto h-(--thumb) rounded-full bg-muted-foreground group-data-[shape=square]/switch:rounded-sm',
            'start-[2px] end-[calc(100%-var(--thumb)-2px)] data-checked:start-[calc(100%-var(--thumb)-2px)] data-checked:end-[2px] data-checked:bg-checked-foreground',
            '[transition:inset-inline-start_calc(260ms*var(--motion-speed))_var(--ease-glide),inset-inline-end_calc(420ms*var(--motion-speed))_var(--ease-glide)_calc(80ms*var(--motion-speed)),background-color_calc(200ms*var(--motion-speed))_var(--ease-out)]',
            'data-checked:[transition:inset-inline-end_calc(260ms*var(--motion-speed))_var(--ease-glide),inset-inline-start_calc(420ms*var(--motion-speed))_var(--ease-glide)_calc(80ms*var(--motion-speed)),background-color_calc(200ms*var(--motion-speed))_var(--ease-out)]',
            // Pressed, it stretches 4px towards where it is going, on the bounce curve, and springs there on release.
            'group-not-data-disabled/switch:group-not-data-readonly/switch:group-active/switch:end-[calc(100%-var(--thumb)-6px)]',
            'group-not-data-disabled/switch:group-not-data-readonly/switch:group-active/switch:data-checked:start-[calc(100%-var(--thumb)-6px)] group-not-data-disabled/switch:group-not-data-readonly/switch:group-active/switch:data-checked:end-[2px]',
            'group-active/switch:[transition:inset-inline-start_calc(200ms*var(--motion-speed))_var(--ease-bounce),inset-inline-end_calc(200ms*var(--motion-speed))_var(--ease-bounce),background-color_calc(200ms*var(--motion-speed))_var(--ease-out)]!',
            'motion-reduce:transition-none!',
          )}
          />
        </>
      )}
    </SwitchPrimitive>
  )
}

type SwitchIndicatorProps = Omit<ComponentProps<'span'>, 'children'> & {
  checked: boolean
}

// A switch's look with no control of its own, for a checkbox menu item that reads as a switch:
// the item stays the one control, and the thumb still travels on the motion style's curve.
function SwitchIndicator({ checked, className, ...props }: SwitchIndicatorProps) {
  return (
    <span
      aria-hidden="true"
      data-checked={checked ? '' : undefined}
      className={cn(
        'group/indicator relative inline-flex h-[18px] w-[30px] flex-none items-center rounded-pill p-0',
        'border border-(--track-border) bg-(--track) transition-[background-color,border-color] duration-[calc(200ms*var(--motion-speed))] ease-out motion-reduce:transition-none',
        'data-checked:bg-checked',
        className,
      )}
      {...props}
    >
      {/* The same thumb as the Switch's, at this size (12px, 2px in): placed by its two edges, the leading
          one in 260ms and the trailing one 420ms, 80ms late, so it stretches as it travels. */}
      <span
        className={cn(
          'absolute top-[2px] bottom-[2px] rounded-full bg-muted-foreground',
          'start-[2px] end-[calc(100%-14px)] group-data-checked/indicator:start-[calc(100%-14px)] group-data-checked/indicator:end-[2px] group-data-checked/indicator:bg-checked-foreground',
          '[transition:inset-inline-start_calc(260ms*var(--motion-speed))_var(--ease-glide),inset-inline-end_calc(420ms*var(--motion-speed))_var(--ease-glide)_calc(80ms*var(--motion-speed)),background-color_calc(200ms*var(--motion-speed))_var(--ease-out)]',
          'group-data-checked/indicator:[transition:inset-inline-end_calc(260ms*var(--motion-speed))_var(--ease-glide),inset-inline-start_calc(420ms*var(--motion-speed))_var(--ease-glide)_calc(80ms*var(--motion-speed)),background-color_calc(200ms*var(--motion-speed))_var(--ease-out)]',
          'motion-reduce:transition-none',
        )}
      />
    </span>
  )
}

type ThumbPlace = readonly [start: number | string, end: number | string]

/**
 * The kit thumb's motion for a thumb a page draws itself (an inline style on an absolutely placed span):
 * placed by its two edges, `off` and `on` being [start, end] insets, the leading edge moves in 260ms and the
 * trailing one in 420ms, 80ms late, on the glide curve, so it stretches as it travels; pressed, it moves
 * in 200ms on the bounce curve. Colours ease in 200ms. `reduce` (the person's reduced motion) stills it.
 * `onAtStart`: the on place is the start end (a thumb that covers the word not chosen), so it travels the other way.
 */
function switchThumbStyle({
  checked,
  off,
  on,
  pressed = false,
  reduce = false,
  onAtStart = false,
}: {
  checked: boolean
  off: ThumbPlace
  on: ThumbPlace
  pressed?: boolean
  reduce?: boolean | null
  onAtStart?: boolean
}): CSSProperties {
  const px = (v: number | string) => (typeof v === 'number' ? `${v}px` : v)
  const [start, end] = checked ? on : off
  // The edge in the direction it travels leads.
  const towardEnd = checked !== onAtStart
  const lead = towardEnd ? 'inset-inline-end' : 'inset-inline-start'
  const trail = towardEnd ? 'inset-inline-start' : 'inset-inline-end'
  const t = (ms: number) => `calc(${ms}ms * var(--motion-speed))`
  const colours = `background-color ${t(200)} var(--ease-out), border-color ${t(200)} var(--ease-out)`
  return {
    position: 'absolute',
    insetInlineStart: px(start),
    insetInlineEnd: px(end),
    transition: reduce
      ? 'none'
      : pressed
        ? `inset-inline-start ${t(200)} var(--ease-bounce), inset-inline-end ${t(200)} var(--ease-bounce), ${colours}`
        : `${lead} ${t(260)} var(--ease-glide), ${trail} ${t(420)} var(--ease-glide) ${t(80)}, ${colours}`,
  }
}

export { Switch, SwitchIndicator, switchThumbStyle }
export type { SwitchIndicatorProps, SwitchProps }
