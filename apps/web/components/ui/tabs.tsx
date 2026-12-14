'use client'

// After shadcn's ui-sdk base (registry/bases/ui-sdk/ui/tabs.tsx): its parts and props (TabsList's variant, default
// or line), with the kit's classes where shadcn has its cn-* placeholders. The selection mark is the kit's sliding
// indicator: a pill for default, an underline for line, as shadcn draws them. Kit additions: Tabs' variant, TabsList's
// bare variant, size, phone and indicator (override the mark, or false for none), TabsIndicator and TabsPanels.
import {
  Tabs as TabsPrimitive,
  TabsIndicator as TabsIndicatorPrimitive,
  TabsList as TabsListPrimitive,
  TabsPanel as TabsPanelPrimitive,
  TabsTab as TabsTabPrimitive,
} from '@ui-sdk/react/tabs'
import { Children, isValidElement, useLayoutEffect, useRef, type ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { useSettled } from '@/components/ui/use-settled'

type WithClassName<P> = Omit<P, 'className'> & { className?: string }

type TabsProps<T extends string = string> = WithClassName<
  ComponentProps<typeof TabsPrimitive<T>>
> & {
  /**
   * `line` is plain text tabs with the current one underlined, to sit in a bar (a code listing's header) with no
   * gap to what they switch; use it with `indicator="underline"` on the list. The default is the pill segments; `compact` keeps them but sits them nearer
   * the panel below.
   */
  variant?: 'default' | 'line' | 'compact'
}

function Tabs<T extends string = string>({
  className,
  variant = 'default',
  orientation = 'horizontal',
  ...props
}: TabsProps<T>) {
  return (
    <TabsPrimitive<T>
      orientation={orientation}
      className={cn('grid gap-6 data-[variant=compact]:gap-(--space-16) data-[orientation=vertical]:grid-cols-[auto_1fr] data-[orientation=vertical]:items-start', 'data-[variant=line]:gap-0', className)}
      data-variant={variant}
      {...props}
    />
  )
}

type TabsListProps = WithClassName<ComponentProps<typeof TabsListPrimitive>> & {
  /**
   * The mark that slides to the selected tab, on the motion style's curve: by default a `pill`, and an `underline`
   * for the line variant, as in shadcn; `false` for none. A `TabsIndicator` placed among the children is used instead.
   */
  indicator?: TabsIndicatorVariant | false
  /**
   * The list's frame. `default` is the pill track (a rounded frame around the tabs). `bare` drops the frame and its
   * padding and keeps the tabs round. `line` also squares the tabs and stretches the list to its row, with one rule
   * under them (beside them in a vertical list): pair it with `indicator="underline"` for an underlined tab set.
   */
  variant?: 'default' | 'bare' | 'line'
  /** `sm`: tabs 10px from their words, for a list that shares its line with a search and filters (People's R20). */
  size?: 'default' | 'sm'
  /** `fill`: on a phone the list takes its row's whole width and the tabs share it, 6px from their words (People's F0). */
  phone?: 'fill'
}

function TabsList({ className, variant = 'default', indicator = variant === 'line' ? 'underline' : 'pill', size = 'default', phone, children, ...props }: TabsListProps) {
  const mark = indicator ? <TabsIndicator variant={indicator} /> : null
  // Children may be a function of the list's state; then the mark goes after what it returns.
  const content =
    typeof children === 'function'
      ? (state: Parameters<typeof children>[0]) => (
          <>
            {children(state)}
            {mark}
          </>
        )
      : (
          <>
            {children}
            {Children.toArray(children).some((child) => isValidElement(child) && child.type === TabsIndicator) ? null : mark}
          </>
        )
  return (
    <TabsListPrimitive
      className={cn(
        // One row: tabs that outgrow it scroll sideways inside the list rather than wrapping into a second.
        'c-tabs-list inline-flex max-w-full flex-nowrap justify-self-start gap-1 overflow-x-auto p-1 [scrollbar-width:none]',
        // --tabs-radius is the tabs' and the indicator's corner: one value, so the mark always fits the tab.
        'rounded-pill border border-border-muted [--tabs-radius:var(--radius-pill)]',
        // In a line tab set: no track, no frame; the bar around the list is the frame.
        'in-data-[variant=line]:gap-0 in-data-[variant=line]:rounded-none in-data-[variant=line]:border-0 in-data-[variant=line]:bg-transparent! in-data-[variant=line]:p-0',
        // A bare list: no frame, no track padding. A line list: also square tabs (--tabs-radius), no gap, one rule on the
        // side that faces the panel, stretched to its row.
        'data-[list-variant=bare]:border-0 data-[list-variant=bare]:p-0',
        'data-[size=sm]:[&>.c-tabs-trigger]:gap-1.5 data-[size=sm]:[&>.c-tabs-trigger]:px-2.5',
        'max-md:data-[phone=fill]:flex max-md:data-[phone=fill]:w-full max-md:data-[phone=fill]:[&>.c-tabs-trigger]:flex-1 max-md:data-[phone=fill]:[&>.c-tabs-trigger]:px-1.5',
        'data-[list-variant=line]:justify-self-stretch data-[list-variant=line]:gap-0 data-[list-variant=line]:rounded-none data-[list-variant=line]:border-x-0 data-[list-variant=line]:border-t-0 data-[list-variant=line]:p-0 data-[list-variant=line]:[--tabs-radius:0px]',
        'data-[list-variant=line]:data-[orientation=vertical]:rounded-none data-[list-variant=line]:data-[orientation=vertical]:border-b-0 data-[list-variant=line]:data-[orientation=vertical]:border-e',
        // Vertical: the 4px track padding keeps the corners concentric with the 36px tabs.
        'data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch data-[orientation=vertical]:rounded-[min(var(--radius-pill),22px)]',
        // With a sliding indicator, the indicator is the selection mark and the tabs sit above it.
        '[&:has(>.c-tabs-indicator)]:relative [&:has(>.c-tabs-indicator)]:isolate',
        '[&:has(>.c-tabs-indicator)>.c-tabs-trigger]:relative [&:has(>.c-tabs-indicator)>.c-tabs-trigger]:z-1',
        '[&:has(>.c-tabs-indicator)>.c-tabs-trigger[data-selected]]:bg-transparent',
        '[&:has(>.c-tabs-indicator:not([data-variant=pill]))>.c-tabs-trigger[data-selected]]:text-foreground',
        // On a raised surface (a card, a dialog, a sheet, a popover) the pill may be that surface's own colour (Paper's
        // white): the list takes the design's track there, as a segmented control does, so the selection still shows.
        '[:is([data-slot=card],[data-slot=dialog-content],[data-slot=drawer-content],[data-slot=popover-content])_&]:[&:has(>.c-tabs-indicator[data-variant=pill])]:bg-(--track)',
        className,
      )}
      data-list-variant={variant}
      data-size={size === 'default' ? undefined : size}
      data-phone={phone}
      {...props}
    >
      {content}
    </TabsListPrimitive>
  )
}

type TabsTriggerProps = WithClassName<ComponentProps<typeof TabsTabPrimitive>> & {
  /** `icon` is a square tab for an icon alone (give it an `aria-label`); the default fits its label. */
  size?: 'default' | 'icon'
}

function TabsTrigger({
  className,
  size = 'default',
  ...props
}: TabsTriggerProps) {
  return (
    <TabsTabPrimitive
      className={cn(
        'c-tabs-trigger inline-flex min-h-9 items-center justify-center gap-2 rounded-(--tabs-radius,var(--radius-pill)) border-0 bg-transparent px-[18px] py-2',
        '[font-family:inherit] [font-style:inherit] text-sm font-control leading-label tracking-[0] whitespace-nowrap text-muted-foreground cursor-pointer',
        // Keyframery's tab: colours 150ms out; a press gives to 0.96 and comes back on the glide curve.
        '[transition:background-color_calc(150ms*var(--motion-speed))_var(--ease-out),color_calc(150ms*var(--motion-speed))_var(--ease-out),scale_calc(150ms*var(--motion-speed))_var(--ease-glide)] motion-reduce:transition-none',
        'not-data-disabled:active:scale-[0.96]',
        'not-data-selected:not-data-disabled:hover:bg-accent not-data-selected:not-data-disabled:hover:text-foreground',
        'data-selected:bg-active data-selected:text-active-foreground data-disabled:cursor-not-allowed data-disabled:opacity-40',
        '[&_svg]:size-4 [&_svg]:flex-none',
        size === 'icon' && 'w-9 flex-none px-0',
        // In a line tab set: mono text on the bar, no fill or pill; the list's underline marks the current one.
        'in-data-[variant=line]:min-h-8 in-data-[variant=line]:rounded-none in-data-[variant=line]:px-2 in-data-[variant=line]:font-(family-name:--font-mono) in-data-[variant=line]:shadow-none',
        'in-data-[variant=line]:bg-transparent! in-data-[variant=line]:not-data-selected:not-data-disabled:hover:text-muted-foreground in-data-[variant=line]:data-selected:text-foreground',
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: WithClassName<ComponentProps<typeof TabsPanelPrimitive>>) {
  return (
    <TabsPanelPrimitive
      className={cn(
        'grid min-w-0 content-start gap-4',
        // Keyframery's panel: it comes in from the side the selection moved to (32px across, 24px down or up)
        // out of a 6px blur, 460ms on the glide curve.
        'transition-[opacity,translate,filter] duration-[calc(460ms*var(--motion-speed))] ease-glide motion-reduce:transition-none',
        'data-starting-style:opacity-0 data-starting-style:blur-[6px]',
        'data-starting-style:data-[activation-direction=right]:translate-x-8 data-starting-style:data-[activation-direction=left]:-translate-x-8',
        'data-starting-style:data-[activation-direction=down]:translate-y-6 data-starting-style:data-[activation-direction=up]:-translate-y-6',
        className,
      )}
      {...props}
    />
  )
}

/**
 * Holds the panels in one place, so changing tab cross-fades them: the old panel fades (and slides) out
 * on top of the new one coming in, instead of vanishing and leaving an empty frame. ui-sdk keeps the
 * outgoing panel, marked data-ending-style, until its transition ends. Without it, panels swap as before.
 */
function TabsPanels({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="tabs-panels"
      className={cn(
        'grid min-w-0 *:[grid-area:1/1]',
        // The outgoing panel leaves the other way (24px) into a 6px blur, quicker: 200ms on the out curve.
        '[&>[data-ending-style]]:pointer-events-none [&>[data-ending-style]]:opacity-0 [&>[data-ending-style]]:blur-[6px]',
        '[&>[data-ending-style]]:duration-[calc(200ms*var(--motion-speed))] [&>[data-ending-style]]:ease-out',
        '[&>[data-ending-style][data-activation-direction=right]]:-translate-x-6 [&>[data-ending-style][data-activation-direction=left]]:translate-x-6',
        '[&>[data-ending-style][data-activation-direction=down]]:-translate-y-6 [&>[data-ending-style][data-activation-direction=up]]:translate-y-6',
        className,
      )}
      {...props}
    />
  )
}

type TabsIndicatorVariant = 'pill' | 'underline' | 'soft' | 'outline'

type TabsIndicatorProps = WithClassName<
  ComponentProps<typeof TabsIndicatorPrimitive>
> & {
  /**
   * `pill` slides a filled pill behind the selected tab; `underline` slides a bar under it (beside it in a vertical
   * list); `soft` slides the soft selection fill (the tint of a selected row); `outline` slides a 1px ring with no fill.
   */
  variant?: TabsIndicatorVariant
}

/**
 * A marker that slides to the selected tab. Put it last inside `TabsList`;
 * ui-sdk measures the selected tab and the CSS follows it.
 */
function TabsIndicator({
  className,
  variant = 'pill',
  ...props
}: TabsIndicatorProps) {
  // The indicator takes its first place without moving: its glide starts once the page has settled.
  const settled = useSettled()
  const mirror = useRef<HTMLSpanElement>(null)
  // After Keyframery's, a pill carries a copy of the tabs' labels in the chosen colour, clipped to itself, so a label
  // changes colour exactly where the pill's edge passes. The copy follows the tabs' words and icons as they change.
  useLayoutEffect(() => {
    const row = mirror.current
    const key = row?.parentElement?.parentElement
    const list = key?.parentElement
    if (!row || !key || !list || variant === 'underline') return
    // Tabs replaced after mount (their counts arrive, a page re-renders them) are watched too: each copy, the tabs
    // there now are observed, or a tab that later moves or grows would leave its copy behind.
    const resize = new ResizeObserver(() => copy())
    const copy = () => {
      // Each copy sits exactly where its tab is, at its size, whatever layout the list has.
      const tabs = [...list.querySelectorAll<HTMLElement>(':scope > .c-tabs-trigger')]
      for (const tab of tabs) resize.observe(tab)
      row.replaceChildren(
        ...tabs.map((tab) => {
          const span = document.createElement('span')
          span.className = tab.className
          // A tab's own inline style too (a page may align its text), before the copy is placed over it.
          span.style.cssText = tab.style.cssText
          span.innerHTML = tab.innerHTML
          span.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'))
          // Measured from the layout, not the screen: a tab still shrunk by its press (scale 0.97) would leave its copy
          // smaller and to one side. offset* run from the list's padding edge, the indicator's own frame.
          Object.assign(span.style, {
            position: 'absolute',
            margin: '0',
            left: `${tab.offsetLeft}px`,
            top: `${tab.offsetTop}px`,
            width: `${tab.offsetWidth}px`,
            height: `${tab.offsetHeight}px`,
          })
          return span
        }),
      )
    }
    copy()
    const observer = new MutationObserver((records) => {
      if (records.some((record) => !key.contains(record.target))) copy()
    })
    observer.observe(list, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style'] })
    resize.observe(list)
    // Web fonts change every tab's width once they load.
    void document.fonts?.ready.then(copy)
    return () => {
      observer.disconnect()
      resize.disconnect()
    }
  }, [variant])
  return (
    <TabsIndicatorPrimitive
      className={cn(
        // ui-sdk writes the selected tab's box as --active-tab-*. After Keyframery's, the indicator stretches as
        // it moves: each edge is two registered lengths (globals.css) given the same target, one fast (260ms)
        // and one slow (380ms, 80ms late), and the box spans from the lesser to the greater, so the leading
        // edge runs ahead and the trailing one catches up, whichever way it goes.
        'c-tabs-indicator pointer-events-none absolute z-0 not-data-[variant=underline]:z-2 rounded-(--tabs-radius,var(--radius-pill)) bg-active',
        '[--tab-la:var(--active-tab-left)] [--tab-lb:var(--active-tab-left)] [--tab-ra:calc(var(--active-tab-left)+var(--active-tab-width))] [--tab-rb:calc(var(--active-tab-left)+var(--active-tab-width))]',
        '[--tab-ta:var(--active-tab-top)] [--tab-tb:var(--active-tab-top)] [--tab-ba:calc(var(--active-tab-top)+var(--active-tab-height))] [--tab-bb:calc(var(--active-tab-top)+var(--active-tab-height))]',
        '[--tab-l:min(var(--tab-la),var(--tab-lb))] [--tab-r:max(var(--tab-ra),var(--tab-rb))] [--tab-t:min(var(--tab-ta),var(--tab-tb))] [--tab-b:max(var(--tab-ba),var(--tab-bb))]',
        'top-(--tab-t) left-(--tab-l) h-[calc(var(--tab-b)-var(--tab-t))] w-[calc(var(--tab-r)-var(--tab-l))]',
        'data-settled:[transition:--tab-la_calc(260ms*var(--motion-speed))_var(--ease-out),--tab-ra_calc(260ms*var(--motion-speed))_var(--ease-out),--tab-ta_calc(260ms*var(--motion-speed))_var(--ease-out),--tab-ba_calc(260ms*var(--motion-speed))_var(--ease-out),--tab-lb_calc(380ms*var(--motion-speed))_var(--ease-out)_calc(80ms*var(--motion-speed)),--tab-rb_calc(380ms*var(--motion-speed))_var(--ease-out)_calc(80ms*var(--motion-speed)),--tab-tb_calc(380ms*var(--motion-speed))_var(--ease-out)_calc(80ms*var(--motion-speed)),--tab-bb_calc(380ms*var(--motion-speed))_var(--ease-out)_calc(80ms*var(--motion-speed))] motion-reduce:transition-none',
        // A 2px line in the pill's fill would vanish on the page: the underline is drawn in the text colour.
        'data-[variant=underline]:top-[calc(var(--tab-b)-2px)] data-[variant=underline]:h-0.5 data-[variant=underline]:rounded-none data-[variant=underline]:bg-foreground',
        'data-[variant=underline]:data-[orientation=vertical]:top-(--tab-t) data-[variant=underline]:data-[orientation=vertical]:left-[calc(var(--tab-r)-2px)]',
        'data-[variant=underline]:data-[orientation=vertical]:h-[calc(var(--tab-b)-var(--tab-t))] data-[variant=underline]:data-[orientation=vertical]:w-0.5',
        // soft and outline: the mirrored labels take the colour that reads on them (--tabs-key-fg).
        'data-[variant=soft]:bg-selected data-[variant=soft]:[--tabs-key-fg:var(--selected-foreground)]',
        'data-[variant=outline]:bg-transparent data-[variant=outline]:shadow-[inset_0_0_0_1px_var(--border)] data-[variant=outline]:[--tabs-key-fg:var(--foreground)]',
        // The first placement lands without sliding in from the corner.
        'data-[activation-direction=none]:transition-none',
        className,
      )}
      data-variant={variant}
      data-settled={settled ? '' : undefined}
      {...props}
    >
      {variant !== 'underline' && (
        <span
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden rounded-[inherit] [--tab-la:inherit] [--tab-lb:inherit] [--tab-ta:inherit] [--tab-tb:inherit]"
        >
          <span
            ref={mirror}
            className={cn(
              'absolute',
              '[--tab-la:inherit] [--tab-lb:inherit] [--tab-ta:inherit] [--tab-tb:inherit]',
              'top-[calc(min(var(--tab-ta),var(--tab-tb))*-1)] left-[calc(min(var(--tab-la),var(--tab-lb))*-1)]',
              // The chosen colour; a page that draws the pill another way names its text colour in --tabs-key-fg.
              '[&>*]:text-[var(--tabs-key-fg,var(--active-foreground))]! [&>*]:bg-transparent! [&>*]:shadow-none! [&>*]:border-transparent! [&>*]:transition-none! [&>*]:scale-100!',
            )}
          />
        </span>
      )}
    </TabsIndicatorPrimitive>
  )
}

export { Tabs, TabsContent, TabsIndicator, TabsList, TabsPanels, TabsTrigger }
export type { TabsIndicatorProps, TabsIndicatorVariant, TabsListProps, TabsProps, TabsTriggerProps }
