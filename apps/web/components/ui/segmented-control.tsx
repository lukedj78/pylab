'use client'

import {
  SegmentedControl as SegmentedControlPrimitive,
  SegmentedControlIndicator as SegmentedControlIndicatorPrimitive,
  SegmentedControlItem as SegmentedControlItemPrimitive,
} from '@ui-sdk/react/segmented-control'
import { useLayoutEffect, useRef, type ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { useSettled } from '@/components/ui/use-settled'

type WithClassName<P> = Omit<P, 'className'> & { className?: string }

type SegmentedControlSize = 'sm' | 'default' | 'lg'

type SegmentedControlProps<T extends string = string> = WithClassName<
  ComponentProps<typeof SegmentedControlPrimitive<T>>
> & {
  size?: SegmentedControlSize
}

function SegmentedControl<T extends string = string>({
  size = 'default',
  className,
  ...props
}: SegmentedControlProps<T>) {
  return (
    <SegmentedControlPrimitive<T>
      data-size={size}
      className={cn(
        // The item radius is concentric with the track: its radius less the 1px edge and 3px padding. A column of
        // pills keeps a card's corner, since the pill radius would round the whole stack.
        'relative isolate inline-flex max-w-full flex-nowrap items-stretch gap-0.5 p-[3px] rounded-pill border border-border-muted bg-(--track)',
        '[--segmented-item-height:calc(var(--control-height)-8px)] [--segmented-item-padding:16px] [--segmented-item-radius:max(0px,calc(var(--radius-pill)-4px))]',
        'data-[size=sm]:[--segmented-item-height:26px] data-[size=sm]:[--segmented-item-padding:12px] data-[size=lg]:[--segmented-item-height:42px] data-[size=lg]:[--segmented-item-padding:22px]',
        'data-[orientation=vertical]:flex-col data-[orientation=vertical]:rounded-surface data-[orientation=vertical]:[--segmented-item-radius:max(0px,calc(var(--radius-surface)-4px))]',
        // With an indicator, it is the checked mark and the items sit above it.
        '[&:has(>.c-segmented-control-indicator)>.c-segmented-control-item[data-checked]]:bg-transparent',
        className,
      )}
      {...props}
    />
  )
}

/**
 * The key under the chosen item. It stretches like the tabs' indicator (after Keyframery's): the edge in the
 * direction of travel leads (260ms), the other follows (380ms, 80ms late), on the out curve. It carries a copy of the
 * items' labels in the chosen colour, clipped to itself, so a label changes colour exactly where the key's edge passes.
 */
function SegmentedControlIndicator({
  className,
  ...props
}: WithClassName<ComponentProps<typeof SegmentedControlIndicatorPrimitive>>) {
  // The indicator takes its first place without moving: its glide starts once the page has settled.
  const settled = useSettled()
  const mirror = useRef<HTMLSpanElement>(null)
  // The copy follows the items' words and icons as they change; it is drawn for the eye only.
  useLayoutEffect(() => {
    const row = mirror.current
    const key = row?.parentElement?.parentElement
    const control = key?.parentElement
    if (!row || !key || !control) return
    const copy = () => {
      const items = [...control.querySelectorAll(':scope > [data-slot=segmented-control-item]')]
      row.replaceChildren(
        ...items.map((item) => {
          const span = document.createElement('span')
          span.className = item.className
          span.innerHTML = item.innerHTML
          span.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'))
          return span
        }),
      )
    }
    copy()
    const observer = new MutationObserver((records) => {
      if (records.some((record) => !key.contains(record.target))) copy()
    })
    observer.observe(control, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return (
    <SegmentedControlIndicatorPrimitive
      className={cn(
        'c-segmented-control-indicator pointer-events-none absolute z-2 rounded-(--segmented-item-radius) bg-active',
        '[--tab-la:var(--segmented-control-indicator-left)] [--tab-lb:var(--segmented-control-indicator-left)] [--tab-ra:calc(var(--segmented-control-indicator-left)+var(--segmented-control-indicator-width))] [--tab-rb:calc(var(--segmented-control-indicator-left)+var(--segmented-control-indicator-width))]',
        '[--tab-ta:var(--segmented-control-indicator-top)] [--tab-tb:var(--segmented-control-indicator-top)] [--tab-ba:calc(var(--segmented-control-indicator-top)+var(--segmented-control-indicator-height))] [--tab-bb:calc(var(--segmented-control-indicator-top)+var(--segmented-control-indicator-height))]',
        'top-[min(var(--tab-ta),var(--tab-tb))] left-[min(var(--tab-la),var(--tab-lb))] h-[calc(max(var(--tab-ba),var(--tab-bb))-min(var(--tab-ta),var(--tab-tb)))] w-[calc(max(var(--tab-ra),var(--tab-rb))-min(var(--tab-la),var(--tab-lb)))]',
        'data-settled:[transition:--tab-la_calc(260ms*var(--motion-speed))_var(--ease-out),--tab-ra_calc(260ms*var(--motion-speed))_var(--ease-out),--tab-ta_calc(260ms*var(--motion-speed))_var(--ease-out),--tab-ba_calc(260ms*var(--motion-speed))_var(--ease-out),--tab-lb_calc(380ms*var(--motion-speed))_var(--ease-out)_calc(80ms*var(--motion-speed)),--tab-rb_calc(380ms*var(--motion-speed))_var(--ease-out)_calc(80ms*var(--motion-speed)),--tab-tb_calc(380ms*var(--motion-speed))_var(--ease-out)_calc(80ms*var(--motion-speed)),--tab-bb_calc(380ms*var(--motion-speed))_var(--ease-out)_calc(80ms*var(--motion-speed))] motion-reduce:transition-none',
        className,
      )}
      data-settled={settled ? '' : undefined}
      {...props}
    >
      <span aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-[inherit] [--tab-la:inherit] [--tab-lb:inherit] [--tab-ta:inherit] [--tab-tb:inherit]">
        {/* The whole row of items, laid out as the control lays them out, moved so it lines up with the real one. Its
            direction is the control's own: a Field around it says data-orientation="vertical" too. */}
        <span
          ref={mirror}
          className={cn(
            'absolute flex flex-nowrap items-stretch gap-0.5 p-[3px] in-[[data-slot=segmented-control][data-orientation=vertical]]:flex-col',
            '[--tab-la:inherit] [--tab-lb:inherit] [--tab-ta:inherit] [--tab-tb:inherit]',
            'top-[calc(min(var(--tab-ta),var(--tab-tb))*-1)] left-[calc(min(var(--tab-la),var(--tab-lb))*-1)]',
            'w-[calc(var(--segmented-control-indicator-left)+var(--segmented-control-indicator-width)+var(--segmented-control-indicator-right))]',
            'h-[calc(var(--segmented-control-indicator-top)+var(--segmented-control-indicator-height)+var(--segmented-control-indicator-bottom))]',
            '[&>*]:text-active-foreground! [&>*]:bg-transparent! [&>*]:transition-none! [&>*]:scale-100!',
          )}
        />
      </span>
    </SegmentedControlIndicatorPrimitive>
  )
}

function SegmentedControlItem({
  className,
  ...props
}: WithClassName<ComponentProps<typeof SegmentedControlItemPrimitive>>) {
  return (
    <SegmentedControlItemPrimitive
      className={cn(
        'c-segmented-control-item relative z-1 m-0 inline-flex min-h-(--segmented-item-height) flex-[1_0_auto] cursor-pointer items-center justify-center gap-2 border-0 px-(--segmented-item-padding) py-0 whitespace-nowrap',
        'rounded-(--segmented-item-radius) bg-transparent text-muted-foreground [font-family:inherit] text-sm font-control leading-label tracking-[0] [&>svg]:size-4 [&>svg]:flex-none',
        'in-[[data-slot=segmented-control][data-orientation=vertical]]:justify-start',
        // After Keyframery's: colours and a press (0.96) on the bounce curve in 200ms.
        'transition-[color,background-color,scale] duration-[calc(200ms*var(--motion-speed))] ease-bounce motion-reduce:transition-none',
        'not-data-checked:not-data-disabled:hover:bg-accent not-data-checked:not-data-disabled:hover:text-foreground not-data-disabled:not-data-readonly:active:scale-[0.96]',
        // Without an indicator the checked item carries the fill itself.
        'data-checked:bg-active data-checked:text-active-foreground data-disabled:cursor-not-allowed data-disabled:opacity-40',
        className,
      )}
      {...props}
    />
  )
}

export { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem }
export type { SegmentedControlProps, SegmentedControlSize }
